# CLAUDE.md

F1 26 telemetry: `listener/` (Python, Docker) captures the game's UDP into
Postgres/TimescaleDB (`schema/`). Cloudflare Workers read it: `web/` (dashboard),
`bot/` (Discord), `news/` (race reports), plus `auth/` (Discord login for
Cloudflare Access). The Workers are an npm workspace sharing `packages/db`.

Pushing to `master` deploys every Worker with no tests run, so run
`npm test --workspaces` and `npm run typecheck --workspaces` first (and `pytest`
in `listener/` if it changed).
