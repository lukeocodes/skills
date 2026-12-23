# Deploying the worker

We use a queue because it lets the web tier stay fast while slow jobs run elsewhere.

1. Run `make build`.
2. Run `make deploy ENV=staging`.
3. Check the dashboard shows the new version.
