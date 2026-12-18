// Reads references/types.tsv: one row per section, in the order the sections must appear.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readText, splitLines } from "./preflight.mjs";

export const TYPES_FILE = fileURLToPath(new URL("../../references/types.tsv", import.meta.url));

// Returns rows as objects. Comment lines, the header row and rows without exactly 8 columns are skipped.
export function loadRows() {
  if (!existsSync(TYPES_FILE)) return null;
  const rows = [];
  for (const line of splitLines(readText(TYPES_FILE))) {
    if (line.startsWith("#")) continue;
    const f = line.split("\t");
    if (f.length !== 8 || f[0] === "type") continue;
    const [type, order, role, count, maxWords, maxSentences, heading, job] = f;
    rows.push({ type, order, role, count, maxWords, maxSentences, heading, job });
  }
  return rows;
}

export const typeNames = (rows) => [...new Set(rows.map((r) => r.type))];

// awk-style numeric value: leading number, else 0.
export const num = (s) => parseFloat(s) || 0;
