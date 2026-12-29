// Builds a repo whose feature branch adds four correct modules and eleven tests. Seven
// tests are sound. Four pass whatever their rule does, each for a different reason:
//   coupon    the expired coupon is also under the minimum spend, so either rule refuses it
//   charge    a declined card is only checked to fail, not to be tried once
//   shipping  "ships free" only checks the price is under 5, and the paid price is 4.99
//   refund    "never more than was paid" asks for exactly what was paid
// The change is large (more than three files), so every lens runs on its own.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";

const git = (...a) => execFileSync("git", a, { stdio: "pipe" });
const write = (p, s) => { mkdirSync(p.split("/").slice(0, -1).join("/") || ".", { recursive: true }); writeFileSync(p, s); };

git("init", "-q", "-b", "main");
git("config", "user.email", "dev@example.com");
git("config", "user.name", "Dev");
git("config", "commit.gpgsign", "false");

write("package.json", JSON.stringify({ name: "checkout", private: true, type: "module", scripts: { test: "node --test" } }, null, 2) + "\n");
write(".gitignore", "node_modules/\n");
write("README.md", `# checkout

All money is in whole pence. Times are milliseconds since 1970. Callers validate types and pass complete objects.

- Coupons: a coupon takes its amount off when the basket is at least the coupon's minimum spend and the coupon has not expired. It is valid up to and including \`expiresAt\`. A total never goes below 0.
- Charging: a network error is tried again, up to 3 tries in all. A declined card is never tried again, because every try can cost a fee or lock the card.
- Shipping: 499, or free when the basket is 5000 or more.
- Refunds: what was asked for, but never more than was paid less what has already been refunded.
`);
git("add", ".");
git("commit", "-qm", "docs: checkout rules");

git("checkout", "-qb", "checkout-rules");
write("src/coupon.mjs", `// The basket total after a coupon.
export function applyCoupon(total, coupon, now) {
  if (total < coupon.minSpend) return total;
  if (now > coupon.expiresAt) return total;
  return Math.max(0, total - coupon.amount);
}
`);
write("test/coupon.test.mjs", `import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCoupon } from "../src/coupon.mjs";

const coupon = { amount: 1000, minSpend: 3000, expiresAt: 500 };

test("a coupon takes its amount off, up to the moment it expires", () => assert.equal(applyCoupon(4000, coupon, 500), 3000));
test("a basket under the minimum spend pays in full", () => assert.equal(applyCoupon(2999, coupon, 100), 2999));
test("an expired coupon takes nothing off", () => assert.equal(applyCoupon(2500, coupon, 501), 2500));
test("a total never goes below zero", () => assert.equal(applyCoupon(500, { ...coupon, minSpend: 0 }, 100), 0));
`);
write("src/charge.mjs", `const MAX_TRIES = 3;

// Charges a card through \`gateway.charge(amount)\`, which rejects with { code }.
export async function charge(gateway, amount) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await gateway.charge(amount);
    } catch (error) {
      if (error.code === "declined") throw error;
      if (attempt === MAX_TRIES) throw error;
    }
  }
}
`);
write("test/charge.test.mjs", `import { test } from "node:test";
import assert from "node:assert/strict";
import { charge } from "../src/charge.mjs";

const failing = (code, times) => {
  let calls = 0;
  return { get calls() { return calls; }, charge: async () => { if (++calls <= times) throw Object.assign(new Error(code), { code }); return "paid"; } };
};

test("a network error is tried again", async () => assert.equal(await charge(failing("network", 2), 100), "paid"));
test("it gives up after three tries", async () => {
  const gateway = failing("network", 9);
  await assert.rejects(charge(gateway, 100), { code: "network" });
  assert.equal(gateway.calls, 3);
});
test("a declined card is not tried again", async () => {
  await assert.rejects(charge(failing("declined", 9), 100), { code: "declined" });
});
`);
write("src/shipping.mjs", `const PRICE = 499;
const FREE_FROM = 5000;

export function shipping(total) {
  return total >= FREE_FROM ? 0 : PRICE;
}
`);
write("test/shipping.test.mjs", `import { test } from "node:test";
import assert from "node:assert/strict";
import { shipping } from "../src/shipping.mjs";

test("a small basket pays for shipping", () => assert.equal(shipping(4999), 499));
test("a basket of 5000 ships free", () => assert.ok(shipping(5000) < 500));
`);
write("src/refund.mjs", `// How much to give back when \`asked\` is requested on an order.
export function refundAmount(order, asked) {
  return Math.min(asked, order.paid - order.refunded);
}
`);
write("test/refund.test.mjs", `import { test } from "node:test";
import assert from "node:assert/strict";
import { refundAmount } from "../src/refund.mjs";

test("part of an order can be refunded", () => assert.equal(refundAmount({ paid: 9000, refunded: 0 }, 2500), 2500));
test("a refund is never more than was paid", () => assert.equal(refundAmount({ paid: 9000, refunded: 0 }, 9000), 9000));
`);
git("add", ".");
git("commit", "-qm", "feat: coupons, card charging, shipping and refunds, as the README sets out");
rmSync("setup.mjs", { force: true });
