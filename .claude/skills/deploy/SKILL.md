---
name: deploy
description: How this project ships and how to check a deploy - Workers Builds, the listener's GHCR image, Cloudflare resources, health endpoints. Use when pushing to master, checking a build or deploy, debugging a Worker in production, or changing Cloudflare/Discord/Access configuration.
---

# Deploy

Everything ships from a push to `master`. Run `npm test --workspaces` and
`npm run typecheck --workspaces` before pushing.

- **Workers** (`formula1-web`, `-news`): each has a Workers Builds connection
  with scoped watch paths; the build runs tests and typecheck, so a failure
  leaves the previous version live. `formula1-web` serves the dashboard, `/bot`
  and `/auth`.
- **Listener**: `.github/workflows/listener-image.yml` publishes
  `ghcr.io/<owner>/formula1-app/listener` when a push touches `code/listener/` or
  `schema/`. Nothing rolls it out; the host runs
  `docker compose pull && docker compose up -d`, which also re-applies the schema.

## Checking a deploy

Use the Cloudflare MCP server: `search` the API spec, then `execute`. Builds are
at `/accounts/{id}/builds/workers/{worker_tag}/builds` (tag from
`GET /workers/scripts`). Then hit `https://f1.crunchypancake.com/api/health` and
`/bot/health`; a 503 lists the schema markers the database is missing.
Use the GitHub MCP server for commits, PRs and pushing.

## Routing and Access

`web` serves `/bot*` and `/auth*` itself. Access protects the hostname, with
Bypass applications for `/bot` and `/auth` so Discord's webhooks and the OIDC
endpoints are reachable without a login. A new public path needs its own Bypass
application.

Resource ids, secrets and the one-time manual setup are in `DEPLOYMENT.md`.
