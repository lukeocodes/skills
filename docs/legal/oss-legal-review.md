## What it does

Checks whether code, data or a model is clear to go public, and writes a report with one status per category: PASS, FLAG or LEGAL-REVIEW. Scripts run the scanners, classify licences and search git history. A fixed checklist covers what a script cannot judge.

It is not legal advice.

It finds and sorts the evidence. Anything marked LEGAL-REVIEW goes to your legal counsel, or for a contribution, to the project's maintainers.

## When to use it

The agent uses it when you say "can we open source this", "make this repo public", "licence scan", "secrets in git history", "sign the CLA" or "is this GPL a problem". It covers three cases:

| Scenario | Use when |
|---|---|
| **A: contribute** | You are sending a change to a project you do not own, often under a CLA or DCO |
| **B: publish** | A repo you own is about to go public, with its full history |
| **C: refresh** | A repo you own is already public, and you want to check what changed since the last review |

Skip it for a repo that stays private, a docs-only change, or a routine PR to your own public repo that adds no dependencies, data or models.

## Prerequisites

- Node 18 or later, on Windows, macOS or Linux.
- git 2.22 or later.
- A secrets scanner: gitleaks or trufflehog. Without one the scan does not start.
- Optional licence tools per ecosystem. The scan lists any that are missing, with the command to install them.

Each script checks these first. If one is missing it prints a `LIMITATION` line saying what to fix, and stops before doing any work.

## The five categories

| Category | Looks for |
|---|---|
| 1. Third-party code and licences | Dependencies, vendored code and copied snippets under terms you cannot ship |
| 2. Data and models | Datasets, weights, sample media and notebooks with unclear origin or terms |
| 3. Secrets | Credentials anywhere in the tree or the history |
| 4. History contamination | Anything that was deleted at HEAD but still sits in an old commit |
| 5. Copyright and leakage | LICENSE, NOTICE, headers, author identities, and internal names you listed |

The licence policy is a default for permissive projects: permissive licences pass, strong copyleft and non-commercial terms are flagged, and weak copyleft, custom and unknown licences go to a person. Edit `references/license-policy.tsv` or pass `--policy` if your project or your counsel says otherwise.

## Common questions

**Does it install the scanners for me?**
No. It tells you what is missing and the command to install it, then waits for you.

**A secret was committed and deleted. Do I have to rewrite history?**
Rotate the credential first, which removes the risk. Rewriting afterwards is optional. For restricted code, personal data or model files in history, a person decides between `git filter-repo` and publishing a clean tree as a new repo.

**Where does the report go?**
Outside the repo, unless you ask for it somewhere else. A PR description or an issue is common. For scenario C, the report records the commit it reviewed, so the next refresh starts from there.

## It's working if

- Every category in the report has a status and a path to its evidence.
- Missing tools appear in the report as limits of the review, not as silent passes.
- Every LEGAL-REVIEW item comes with one specific question to put to a person.
