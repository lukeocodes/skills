# Deploying with Shipit

Shipit was created in 2019 because our old deploy scripts were fragile and nobody understood them. The idea behind it is that every deploy should be a pure function of a git commit, which is why it refuses to deploy a dirty tree. Some people prefer blue-green deploys, others prefer rolling ones, and there is a long history of debate about which is better.

In this tutorial you will learn how Shipit works.

## Options

| Flag | Default | Meaning |
|---|---|---|
| `--env` | staging | Target environment |
| `--canary` | 0 | Percent of traffic sent to the new version first |
| `--timeout` | 600 | Seconds to wait for health checks |
| `--dry-run` | false | Print the plan and stop |

## Steps

First, let's think about why canaries matter. A canary sends a small share of traffic to the new version so a bad release hurts fewer people.

Run `shipit deploy --env production --canary 10`. Then watch the dashboard. If it looks fine, run `shipit promote`.
