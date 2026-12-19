# Tooling

`scan.mjs` runs the commands below for you. This page is for running one by hand: when a tool needs a project environment the script cannot build (installed `node_modules`, an active virtualenv), when a Windows `.cmd` shim cannot be started without a shell, or when re-checking one finding.

Every script is invoked as `node <skill-dir>/scripts/<name>.mjs ...` on every OS. Save every raw output into the evidence dir and pass licence output to `classify-licenses.mjs`. Install nothing without the user's say-so: the hints below come from each tool's own docs.

## Secrets

### gitleaks

Install: macOS `brew install gitleaks`; Linux and Windows a release binary from <https://github.com/gitleaks/gitleaks/releases> (or the Docker image). Since v8.19 the history command is `gitleaks git`; `detect` still works but is deprecated.

```
gitleaks git --redact -f json -r gitleaks.json --log-opts="--all" <repo>              # B: all refs
gitleaks git --redact -f json -r gitleaks.json --log-opts="<base>..HEAD" <repo>       # A
gitleaks git --redact -f json -r gitleaks.json --log-opts="<last-sha>..HEAD" <repo>   # C
```

Exit code 1 means leaks were found (`--exit-code 0` turns that off).

### trufflehog

Install: `brew install trufflehog` on macOS or Linux, or a release binary from <https://github.com/trufflesecurity/trufflehog/releases>. Local repos are given as a `file://` URL. Pass the full URL on Windows (`file:///C:/path/repo`).

```
trufflehog git file:///abs/path/repo --json --results=verified,unverified,unknown                       # B
trufflehog git file:///abs/path/repo --json --since-commit <base> --branch HEAD --results=verified,unknown  # A, C
```

trufflehog's JSON output holds every secret it finds in full. `scan.mjs` runs it and keeps only the locations. If a person runs it by hand, the output goes to a file they read themselves; the agent never reads it.

## Repository and per-file licences

### licensee

Install: `gem install licensee` (needs Ruby). Detects the project's own licence from LICENSE, package manifests and README.

```
licensee detect <repo> --json
```

### scancode-toolkit

Install: `pip install scancode-toolkit` inside a virtualenv (Windows, macOS, Linux). Scans every file for licence text, copyright statements and package manifests. Slow on big trees; `scan.mjs` points it at the exported scope tree only. JSON field names change between major versions; `classify-licenses.mjs` reads `detected_license_expression_spdx` and falls back to older fields.

```
scancode -clp --strip-root --json-pp scancode.json <dir>
```

### reuse (optional)

Install: `pipx install reuse`. Checks the REUSE convention (SPDX headers in each file, licence texts in `LICENSES/`). Information only: not following REUSE is not a finding.

```
reuse --root <dir> lint
```

## Dependency licences per ecosystem

Use the ecosystem names from `detect-ecosystems.mjs`. These tools read installed dependencies, so the project must be installed first by the user.

### node

pnpm projects (needs `pnpm-lock.yaml`; built in to pnpm):

```
pnpm licenses list --json > pnpm-licenses.json
```

npm or yarn projects (install: `npm install -g license-checker-rseidelsohn`; the maintainer marks 6.0.0 as its final release):

```
license-checker-rseidelsohn --json --start <dir> > license-checker.json
```

On Windows both are `.cmd` shims, which Node cannot start without a shell. `scan.mjs` skips them and says so; run them in a terminal yourself.

### python

Install `pip-licenses` into the project's own environment (`pip install -U pip-licenses`). It reports whatever is installed in the active interpreter, so activate the project's virtualenv first or pass `--python=<path>`.

```
pip-licenses --format=json > pip-licenses.json
```

### go

Install: `go install github.com/google/go-licenses/v2@latest`. Prints `package,licence URL,licence type` rows.

```
go-licenses report ./... > go-licenses.csv
```

### rust

Install: `cargo install cargo-license`.

```
cargo license --json > cargo-license.json
```

### Other ecosystems

For Java, Ruby, PHP, .NET, Swift, Dart, Elixir and C/C++ there is no built-in step. Either run scancode over the resolved dependency folder, or export a GitHub SBOM (below), then classify the result.

### Any GitHub-hosted repo: dependency-graph SBOM

GitHub can export an SPDX JSON SBOM with a licence per package. The synchronous endpoint `GET /repos/{owner}/{repo}/dependency-graph/sbom` is closing down; GitHub's docs say it stops on 13 November 2026. Use the report flow instead:

```
gh api /repos/{owner}/{repo}/dependency-graph/sbom/generate-report        # returns sbom_url
gh api <sbom_url>                                                          # 202 while building, then the SBOM
```

Save the SBOM JSON and pass it to `classify-licenses.mjs`.

## History rewrite (only once a remediation is chosen)

Install: `pipx install git-filter-repo`, or your package manager (`brew install git-filter-repo`, `scoop install git-filter-repo`), or drop the single `git-filter-repo` script on PATH. Needs git 2.36+ and Python 3.6+. The git project recommends it over `git filter-branch`.

Work on a fresh clone. GitHub's guide needs git-filter-repo 2.47+ for `--sensitive-data-removal`.

```
git filter-repo --sensitive-data-removal --invert-paths --path <file>        # drop a file from all history
git filter-repo --sensitive-data-removal --replace-text <expressions-file>   # replace strings everywhere
```

A person runs the rewrite and publishes the result, following the host's guide for pushing rewritten history, cached views and pull requests, and asks every collaborator to re-clone. The agent never rewrites history or pushes it.
