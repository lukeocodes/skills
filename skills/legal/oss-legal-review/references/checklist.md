# Manual checklist

The scripts find candidates. This checklist is the judgement they cannot make. Walk it in order, after `scan.mjs` has run, for the categories and scope the scenario table in `SKILL.md` gives. Skip an item only when the scenario column says it does not apply, and write "n/a" in the report.

This is a review aid. It is not legal advice.

Every item ends in exactly one verdict:

- **PASS**: checked, clean, evidence recorded.
- **FLAG**: fix before going ahead (remove, replace, rewrite, rotate), then re-run the scan for that category.
- **LEGAL-REVIEW**: a person decides. Send the evidence and one specific question to your legal counsel, or for a contribution to the project's maintainers. Do not guess.

A category's status is the worst of its items, in the order PASS < FLAG < LEGAL-REVIEW.

## Output format

Record each item on one line, in this exact shape, under its category in the report:

```
<item id> <PASS|FLAG|LEGAL-REVIEW|n/a>: <evidence: path, sha, URL or evidence file and row> <action or question, if not PASS>
```

Example: `1.3 FLAG: src/util/retry.js:12 cites stackoverflow.com/a/<id> (CC BY-SA). Rewrite from scratch.`

## 1. Third-party code and licences

Start from the `licences-*.classified.tsv` files and `licence-markers.tsv`.

- **1.1 Dependency licences come from a tool, not a read of the manifest.** At least one dependency licence tool ran per ecosystem in scope, or the gap is written down as a limitation of the review. Transitive dependencies count: a permissive package that pulls in a copyleft one still brings it in.
- **1.2 Every classified row is settled.** Each FLAG row is removed or replaced. Each LEGAL-REVIEW row (weak copyleft such as LGPL, MPL or EPL; unknown, custom or `NOASSERTION` licences; field-of-use terms) has a question on record. "Unknown" is never treated as permissive. For LGPL, do not decide the dynamic versus static linking question yourself.
- **1.3 Copied-in snippets are found and settled.** Read every `copied-from` marker. Stack Overflow and other Stack Exchange posts are licensed CC BY-SA, a share-alike licence: remove the snippet, rewrite it from scratch, or make sure the project can meet the licence. Code copied from a blog, gist or repo with no licence has no grant at all: remove or rewrite it.
- **1.4 Vendored code keeps its notices.** Every file under a `vendored` folder from `ecosystems.tsv`, and every file with a third-party `copyright` marker, keeps its original licence header unchanged. Changes to vendored code are noted in the file or beside it.
- **1.5 Non-commercial, no-derivatives and source-available terms are absent.** Nothing in scope is under CC BY-NC, CC BY-ND, PolyForm Noncommercial, BUSL, SSPL, Elastic License, Commons Clause or "research use only" terms. Check the `non-commercial` and `source-available` markers as well as the classified rows.
- **1.6 Scenario A only: added dependencies are disclosed.** Each dependency the change adds passes 1.2 on its own, whatever the rest of the target repo uses, and is named with its licence in the PR description.

## 2. Data, models and ML artefacts

Start from the `RISKY` rows in `history.tsv` of category `model-or-binary`, `dataset`, `tabular-data`, `media`, `notebook` and `archive`.

- **2.1 Every artefact is inventoried.** List each model weight file, checkpoint, adapter, tokenizer, dataset, label set, evaluation set, sample media file and notebook in scope, including ones deleted later but still in history.
- **2.2 Every artefact has a known lineage.** For each one, record the source model or corpus, its licence, and the licence of any data it was trained or filtered on. An artefact whose lineage nobody can state is a FLAG on its own: unknown lineage is not a pass.
- **2.3 Licence restrictions travel down the lineage.** Anything derived from a non-commercially licensed model or dataset inherits that restriction. That covers models fine-tuned or distilled from it, labels or transcripts it generated, and data it was used to filter. The Creative Commons NonCommercial licences grant rights over adapted material for non-commercial purposes only. Mark such derivatives FLAG, or LEGAL-REVIEW when the chain is arguable.
- **2.4 Use-restricted model licences are reviewed.** Responsible AI licences (RAIL family) and other model licences with use-based restrictions go to LEGAL-REVIEW, because the restrictions must be passed on to every downstream user.
- **2.5 Weights are published on purpose.** Model weights and checkpoints ship only when someone with authority has decided to release that specific artefact. Otherwise remove them.
- **2.6 No personal or customer data.** Fixtures, seed data, snapshots, sample audio or images and notebook outputs hold no real names, emails, account IDs, voices or faces of identifiable people. Use synthetic or clearly licensed public data. Check notebook output cells, not just code cells.
- **2.7 No licensed or internal-only corpora or benchmarks.** No commercially licensed corpus, internal evaluation set or benchmark answer key is redistributed by being included.
- **2.8 Included data carries its licence.** Each dataset that stays has its licence stated beside it.

## 3. Secrets and credentials

Start from `gitleaks-findings.tsv` and `trufflehog-findings.tsv`, and the `RISKY ... secret` rows in `history.tsv`. Both findings files hold only where each secret is and which rule found it, never the value. To decide whether a finding is real, the user opens the file at that commit and line; do not print or read secret values yourself.

- **3.1 The scan covered the right window.** Scenario B scanned all refs; A scanned the change; C scanned since the last audit. A secret deleted in a later commit is still in history and still counts.
- **3.2 Every finding is triaged.** Each finding is marked real or false positive, with the reason. Do not paste secret values into the report.
- **3.3 Every real secret is rotated.** Revoke and reissue each leaked credential, whether or not history is rewritten later. Record when and by whom. A secret that lived in git is compromised; rotating it is what removes the risk.
- **3.4 Secret-like files are explained.** Each `.env`, key, keystore, credentials or service-account file ever committed is either a harmless example or treated as a leak under 3.3.

## 4. Git history contamination

Start from `history.tsv`: `BLOB`, `RISKY` and `MSG`/`DIFF` rows, and any category 1 to 3 finding whose path is no longer at HEAD.

- **4.1 Deleted is not gone.** Every finding from categories 1 to 3 is checked against history, not just HEAD. `at-HEAD no` rows are content that will still be published with the history.
- **4.2 Pick the remediation by what leaked.**
  - Secrets only: rotate (3.3). Rewriting history is then optional, because a revoked credential is harmless.
  - Third-party code under a restrictive licence, restricted data, personal data or model artefacts were ever committed: LEGAL-REVIEW. A person decides between rewriting and publishing from a clean tree.
  - Commit messages or author identities leak sensitive content: rewrite, or publish from a clean tree.
- **4.3 The chosen path is carried out properly.**
  - Rewrite: use `git filter-repo`, not `git filter-branch`. Every commit hash from the first changed commit onwards changes, signatures on rewritten commits are lost, and old clones and forks can push the data back. Coordinate with every collaborator and have them re-clone. On a host that has already published the data, follow its sensitive-data removal process, since cached views and pull requests can still reference old commits.
  - Fresh tree: copy the clean files into a new repository with a new first commit, and publish that instead. Keep the old repository private.
- **4.4 Record what was cleaned.** The report keeps the finding, the decision and the date, even after the data is gone.

## 5. Copyright, attribution and internal leakage

Start from `leakage-markers.tsv`, the `copyright` markers and the `DOMAIN` and `IDENTITY` rows.

- **5.1 The root LICENSE is right.** A `LICENSE` file at the root holds the licence the project is published under. Source files carry headers or SPDX identifiers if the project uses them (REUSE is one convention for this).
- **5.2 NOTICE is right, and minimal.** When a bundled dependency (often Apache-2.0) ships a NOTICE file, its required parts are carried into the project's NOTICE. NOTICE holds only what is legally required; licence texts belong in LICENSE or a `LICENSES/` folder. Only bundled code counts; dependencies installed separately by the user do not.
- **5.3 Authorship claims are true.** Files presented as the project's own work are its own work, not lightly edited copies of tutorials or other repos.
- **5.4 No internal leakage.** No internal hostnames, private IPs, internal tool links (ticket trackers, chat, wikis, internal docs), unannounced product names, codenames or customer names in code, comments, tests, fixtures, docs or commit messages. Each `internal-host`, `private-ip`, `internal-tool` and `pattern:` row is fixed or explained.
- **5.5 Commit identities are fine to publish.** Every author, committer and trailer email in `IDENTITY` rows belongs to someone who agreed to have it published. `personal-webmail` and `machine-default` domains get a second look.
- **5.6 Public-facing docs point to public places.** README, CONTRIBUTING and SECURITY name public channels and a public security contact, not internal chat or wikis.
- **5.7 Scenario A only: the contribution representations hold.** Under a CLA or the Developer Certificate of Origin you state that the contribution is your own work, or that the parts that are not are covered by a suitable open source licence and disclosed, and that you have the right to submit it (an employer agreement can affect this). Walk every changed file. If any representation is uncertain, it is LEGAL-REVIEW, and you do not sign or submit until it is settled.

## 6. Escalation triggers

Whatever the category, these go to LEGAL-REVIEW and never to your own judgement:

1. Any LGPL dependency, however it is linked.
2. Non-commercial, no-derivatives, source-available or research-only material that you want to keep, or that stays in history after removal. (Removing it from HEAD is a FLAG fix; keeping it is not your call.)
3. Any model, dataset or label set with unknown lineage, or lineage that touches a restricted licence.
4. Restricted data or third-party code that was committed and later removed.
5. A contribution representation you cannot stand behind.
6. A disagreement between what a scanner reports and what you know about a dependency.
