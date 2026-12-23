# shipit.toml

## env

Type: string. Required. The target environment, one of `staging` or `production`.

## canary

Type: integer, 0 to 100. Default 0. Percent of traffic sent to the new version before promotion.

## timeout

Type: integer, seconds. Default 600. How long to wait for health checks to pass.
