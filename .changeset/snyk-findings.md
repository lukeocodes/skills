---
"lukeocodes-skills": patch
---

Close the Snyk findings on `seo`, `aeo` and `oss-legal-review`. `indexnow-check.mjs` reads the key from the key file (`--key-file`) and never prints it, and `--new <folder>` writes the key file instead of printing the key. `robots-check.mjs` echoes only rule patterns that look like URL paths. `oss-legal-review` stores trufflehog findings as locations only (`trufflehog-findings.tsv`), never secret values, and the agent never rewrites history or force-pushes. All three skills treat fetched or scanned text as data.
