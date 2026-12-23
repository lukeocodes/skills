import { total } from "./price.mjs";

const cases = [
  [100, "SAVE10", 90],
  [100, "save10", 90],
  [19.99, "WELCOME5", 18.99],
  [50, "NOPE", 50],
];
let failed = 0;
for (const [price, code, want] of cases) {
  const got = total(price, code);
  if (got !== want) { console.log(`FAIL total(${price}, ${code}) = ${got}, want ${want}`); failed++; }
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
