---
name: deploy
description: How this project ships and how to check a deploy - Workers Builds, the listener's GHCR image, Cloudflare resources, health endpoints. Use when pushing to master, checking a build or deploy, debugging a Worker in production, or changing Cloudflare/Discord/Access configuration.
---

# Deploy

Everything ships from a push to `master`. Workers Builds runs no tests, so run
`npm test --workspaces` and `npm run typecheck --workspaces` before pushing.

- **Workers** (`formula1-web`, `-bot`, `-auth`, `-news`): each has a Workers
  Builds connection with its package as root directory. Every push redeploys all
  four, docs-only commits included.
- **Listener**: `.github/workflows/listener-image.yml` publishes
  `ghcr.io/<owner>/formula1-app/listener` when a push touches `listener/` or
  `schema/`. Nothing rolls it out; the host runs
  `docker compose pull && docker compose up -d`, which also re-applies the schema.

## Checking a deploy

Use the Cloudflare MCP server: `search` the API spec, then `execute`. Builds are
at `/accounts/{id}/builds/workers/{worker_tag}/builds` (tag from
`GET /workers/scripts`). Then hit `https://f1.crunchypancake.com/api/health` and
`/bot/health`; a 503 lists the schema markers the database is missing.
Use the GitHub MCP server for commits, PRs and pushing.

## Routing and Access

`bot` and `auth` are path routes (`/bot*`, `/auth*`) on `web`'s hostname, and
routes don't strip the prefix. Access protects the `formula1-web` Worker, not the
hostname, which is why Discord's webhooks and the OIDC endpoints are reachable
without a login. Moving either into `web` puts it behind Access.

Resource ids, secrets and the one-time manual setup are in `DEPLOYMENT.md`.
