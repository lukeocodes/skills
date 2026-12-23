import { readFileSync } from "node:fs";

const codes = JSON.parse(readFileSync(new URL("./codes.json", import.meta.url), "utf8"));

export function discountFor(code) {
  return codes[code.toUpperCase()] ?? 0;
}

export function total(price, code) {
  const pct = discountFor(code);
  return Math.round((price - (price * pct) / 100) * 100) / 100;
}
