# CLAUDE.md

F1 26 telemetry. Everything lives under `code/`: `listener/` (Python, Docker)
captures the game's UDP into Postgres/TimescaleDB (`schema/` at the root).
Cloudflare Workers read it: `web/` (dashboard, plus the Discord bot in
`worker/bot/` and the Discord login for Cloudflare Access in `worker/auth/`) and
`news/` (race reports). The Workers are an npm workspace sharing
`packages/db`.

Pushing to `master` deploys the Workers whose watch paths changed. Their builds
run tests and typecheck, but run `npm test --workspaces` and
`npm run typecheck --workspaces` first (and `pytest` in `code/listener/` if it
changed).
