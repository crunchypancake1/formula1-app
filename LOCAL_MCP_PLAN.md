# Local database MCP server (idea, not started)

A local MCP server that gives agents typed access to the telemetry database, so they stop shelling
into the container and hand-writing SQL against a schema they have to rediscover each session.

## Why

- The host has no `psql`; every check goes through `docker exec -i f1_postgres psql -U postgres f1_app`.
- Scripts that read the database outside a Worker must build their client with `connect()` from
  `@f1/db`, because plain `postgres.js` returns array columns as strings (`fetch_types: false`).
- Agents repeatedly rederive the same facts: which sessions exist, whether a race has a classification
  and whether it is `game` or `derived`, what `news.articles` holds and why a row is `failed`.
- One server is the single place that decides what an agent may read and write.

## Shape

- Runs locally next to the Docker stack and talks to Postgres on `localhost:7005`.
- Built on `@f1/db` (`connect()`, the row models in `schema.ts`, `enumFromCode` for `car_frame`) so
  queries, array parsing and enum resolution match the Workers.
- Read-only by default. Writes (if any) are separate, named tools, never free-form SQL.

## Candidate tools

- `list_sessions` — recent sessions with type, track, start time, whether it has a classification and its source.
- `session_summary` — one session: roster, result, laps, events counts.
- `news_articles` — rows from `news.articles` with status, error, `announced_at`.
- `race_dossier` — the facts `news/src/generate` builds for a session, without calling a model.
- `query` — bounded read-only SQL (statement timeout, row cap, hypertable `timestamp` bound required).

## Open questions

- Whether `query` exists at all, or only the named tools.
- Whether the server also exposes the Cloudflare-side state the news pipeline depends on, or stays database-only.
- Packaging: a workspace under the repo (`mcp/`) wired through `.mcp.json`.
