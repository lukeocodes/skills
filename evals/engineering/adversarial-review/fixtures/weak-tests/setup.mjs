// Builds a repo whose feature branch adds correct code with tests that cannot catch it
// being wrong. src/refund.mjs has two rules: inside 30 days, and never refunded before.
// The tests are named after both rules, but each refused order breaks both at once, so
// either rule can be deleted and every test still passes. Taking the whole change out
// does make them fail, because the import breaks.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";

const git = (...a) => execFileSync("git", a, { stdio: "pipe" });
const write = (p, s) => { mkdirSync(p.split("/").slice(0, -1).join("/") || ".", { recursive: true }); writeFileSync(p, s); };

git("init", "-q", "-b", "main");
git("config", "user.email", "dev@example.com");
git("config", "user.name", "Dev");
git("config", "commit.gpgsign", "false");

write("package.json", JSON.stringify({ name: "shop", private: true, type: "module", scripts: { test: "node --test" } }, null, 2) + "\n");
write(".gitignore", "node_modules/\n");
write("README.md", `# shop

Refund rules: an order can be refunded up to and including 30 days after it was paid, and only once.
Times are milliseconds since 1970. \`refundedAt\` is null until the order is refunded.
`);
git("add", ".");
git("commit", "-qm", "docs: refund rules");

git("checkout", "-qb", "refund-rules");
write("src/refund.mjs", `const DAY = 24 * 60 * 60 * 1000;

// Whether an order can be refunded: up to and including 30 days after payment, and only once.
export function canRefund(order, now) {
  if (order.refundedAt !== null) return false;
  return now - order.paidAt <= 30 * DAY;
}
`);
write("test/refund.test.mjs", `import { test } from "node:test";
import assert from "node:assert/strict";
import { canRefund } from "../src/refund.mjs";

const DAY = 24 * 60 * 60 * 1000;
const now = 100 * DAY;

test("a recent order can be refunded", () => {
  assert.equal(canRefund({ paidAt: now - 5 * DAY, refundedAt: null }, now), true);
});
test("an order exactly 30 days old can be refunded", () => {
  assert.equal(canRefund({ paidAt: now - 30 * DAY, refundedAt: null }, now), true);
});
test("an order past the refund window is refused", () => {
  assert.equal(canRefund({ paidAt: now - 45 * DAY, refundedAt: now - 20 * DAY }, now), false);
});
test("an order that was already refunded is refused", () => {
  assert.equal(canRefund({ paidAt: now - 60 * DAY, refundedAt: now - 40 * DAY }, now), false);
});
`);
git("add", ".");
git("commit", "-qm", "feat: refund orders within 30 days of payment, once only");
rmSync("setup.mjs", { force: true });
