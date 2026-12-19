#!/usr/bin/env node
// report.mjs: print the review report scaffold in Markdown.
//
// Usage: node report.mjs <A|B|C> <target> [--evidence <dir>]
//
//   <target>     the repo URL, PR URL or path being reviewed.
//   --evidence   the evidence dir printed by scan.mjs. When given, the scope,
//                tools, raw-output paths and script results are filled in
//                from its scope.tsv, summary.tsv and history.tsv.
//
// Every verdict field is left as "PASS | FLAG | LEGAL-REVIEW" for the reviewer
// to settle after the manual checklist; the script never picks a verdict.
// Exit: 0 ok, 2 usage, 3 evidence dir unreadable, 4 limitation.

import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { EXIT, Preflight, safePath, die, lines, readText } from "./lib/common.mjs";

const USAGE = "usage: node report.mjs <A|B|C> <target> [--evidence <dir>]";
const NAMES = { A: "A (contribution to a third-party project)", B: "B (publishing your own repo)", C: "C (refreshing an already-public repo)" };

function main() {
  const a = process.argv.slice(2);
  if (a.length < 2 || !NAMES[a[0]]) die(EXIT.USAGE, USAGE);
  const [scenario, target] = a;
  let evidence = null;
  for (let i = 2; i < a.length; i++) {
    if (a[i] === "--evidence" && a[i + 1]) evidence = a[++i];
    else die(EXIT.USAGE, USAGE);
  }
  const pf = new Preflight();
  pf.node();
  pf.finish();

  const scope = {}, tools = [], results = {}, missing = [];
  let history = [];
  if (evidence) {
    try {
      for (const l of lines(readText(safePath(join(evidence, "scope.tsv"))))) { const [k, ...v] = l.split("\t"); if (k) scope[k] = v.join("\t"); }
      for (const l of lines(readText(safePath(join(evidence, "summary.tsv"))))) {
        const c = l.split("\t");
        if (c[0] === "TOOL" && c[2] === "ran") tools.push(c[1]);
        if (c[0] === "RESULT") results[c[1]] = { detail: c[2], file: c[3] };
        if (c[0] === "MISSING") missing.push(c[1]);
      }
      history = lines(readText(safePath(join(evidence, "history.tsv"))));
    } catch (e) {
      die(EXIT.RUNTIME, `report: cannot read evidence in ${evidence}: ${e.message}`);
    }
  }
  const r = (prefix) => Object.entries(results).filter(([k]) => k.startsWith(prefix));
  const res = (prefix) => {
    const rows = r(prefix);
    return rows.length ? rows.map(([k, v]) => `  - \`${k}\`: ${v.detail || "(none)"} (${v.file})`).join("\n") : "  - (no script output)";
  };
  const risky = (cats) => history.filter((l) => l.startsWith("RISKY\t") && cats.includes(l.split("\t")[1]))
    .map((l) => { const [, c, at, p] = l.split("\t"); return `  - ${p} (${c}, ${at === "yes" ? "still at HEAD" : "deleted, still in history"})`; });
  const domains = history.filter((l) => l.startsWith("DOMAIN\t")).map((l) => { const [, n, d, k] = l.split("\t"); return `${d} (${n}, ${k})`; });
  const scopeText = scope.RANGE ? (scope.RANGE === "--all" ? "full tree at HEAD + full history (all refs)" : `${scope.RANGE} (${scope.FILES} files)`) : "<PR diff | full tree + history | delta since <sha>>";
  const today = new Date().toISOString().slice(0, 10);
  const V = "PASS | FLAG | LEGAL-REVIEW";
  const used = tools.length ? tools.join(", ") : "<tools>";

  const md = `# Open source clearance review: ${target}

> This report records a provenance and licence review. It is not legal advice.
> Anything marked LEGAL-REVIEW goes to your legal counsel or the project's maintainers.

- **Scenario**: ${NAMES[scenario]}
- **Target**: ${target}
- **HEAD reviewed**: ${scope.HEAD ?? "<sha>"}
- **Scope**: ${scopeText}
- **Reviewer**: <name>
- **Date**: ${today}
- **Tools run**: ${used}
- **Tools missing**: ${missing.length ? missing.join(", ") : evidence ? "none" : "<tools>"}
- **Evidence**: ${evidence ?? "<path to evidence dir>"}
- **Overall**: ${V}

## 1. Third-party code and licences

- **Script results**:
${res("licences-")}
${res("licence-markers")}
- **Vendored or copied-in code**: <paths, original licence, header kept yes/no, listed in NOTICE yes/no>
- **Snippets from Q&A sites, blogs, gists**: <path, source URL, licence, action>
- **Findings**: <dependency or path, licence, why it matters>
- **Status**: ${V}

## 2. Data, models and ML artefacts

- **Artefacts in scope** (from history-check):
${risky(["model-or-binary", "dataset", "tabular-data", "media", "notebook", "archive"]).join("\n") || "  - (none found by script; confirm manually)"}
- **Lineage per artefact**: <artefact: source, licence of source, licence of training data, confirmed yes/no>
- **Personal or customer data in fixtures, samples, notebooks**: <none | paths>
- **Findings**: <list>
- **Status**: ${V}

## 3. Secrets and credentials

- **Script results**:
${res("secrets-")}
- **Secret-like files ever committed**:
${risky(["secret"]).join("\n") || "  - (none found by script)"}
- **Triage**: <finding: real | false positive, reason>
- **Rotation**: <credential: revoked and reissued at <UTC time> by <who> | pending>
- **Status**: ${V}

## 4. Git history contamination

- **Window scanned**: ${scope.RANGE ?? "<first commit..HEAD | last-audit sha..HEAD>"}
- **Script results**:
${res("history")}
- **Findings**: <sha, path, type: secret | third-party code | restricted data | commit message | author identity>
- **Remediation chosen**: none | rewrite with git filter-repo | publish a fresh repo from a clean tree
- **Status**: ${V}

## 5. Copyright, attribution and internal leakage

- **Script results**:
${res("leakage-markers")}
- **Author and committer email domains**: ${domains.length ? domains.join("; ") : "<list>"}
- **LICENSE at root matches the intended licence**: yes | no
- **NOTICE present and complete (where required)**: yes | no | not needed
- **Internal hostnames, codenames, ticket links, internal tools**: <none | list>
- **README, CONTRIBUTING and SECURITY point to public channels**: yes | no
- **Contribution representations hold (scenario A, CLA or DCO)**: yes | no | n/a, with reasoning
- **Status**: ${V}

## Escalations

- <item, evidence path, the specific question> (to your legal counsel or the project's maintainers)

## Actions before going ahead

- [ ] <action>

## Sign-off

- [ ] Every category is PASS or its FLAG items are fixed and re-scanned
- [ ] Every LEGAL-REVIEW item has an answer on record
- [ ] Every leaked credential is rotated
- [ ] Next refresh (scenario C) starts from HEAD ${scope.HEAD ?? "<sha>"}
`;
  process.stdout.write(md);
  process.exitCode = EXIT.OK;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
