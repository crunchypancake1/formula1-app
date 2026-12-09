# Database MCP server (idea, not started)

Give agents general, safe access to the local Postgres/TimescaleDB instance through an existing
Postgres MCP server, wired into the project's `.mcp.json`. No custom server and no tools tied to any
one feature.

## Why

- The host has no `psql`; every check goes through `docker exec -i f1_postgres psql -U postgres f1_app`.
- Agents rediscover the schema each session and hand-write SQL against it.
- One configured server is the single place that decides what agents may read and write.

## Requirements

- Connects to `localhost:7005` (database `f1_app`) over a dedicated read-only role, not the `postgres` superuser.
- Schema introspection (schemas, tables, columns, keys, indexes) and arbitrary read-only SQL with `EXPLAIN`.
- TimescaleDB awareness (hypertables, chunks) is a bonus; hypertable queries must bound `timestamp`.
- Read-only is enforced by the database role, not only by the server's own checks.

## Candidates (from a web search, none evaluated yet)

- [matpb/postgres-mcp-rs](https://github.com/matpb/postgres-mcp-rs): read-only, PostgreSQL and TimescaleDB, Rust.
- [giantswarm/mcp-timescale](https://github.com/giantswarm/mcp-timescale): read-only, TimescaleDB tools (`list_hypertables`, `list_chunks`).
- [YawLabs/postgres-mcp](https://github.com/YawLabs/postgres-mcp): read-only by default, introspection, explain plans, health checks.
- [crystaldba/postgres-mcp](https://github.com/crystaldba/postgres-mcp) (Postgres MCP Pro): schema exploration, query execution, explain analysis, index tuning.
- The original `@modelcontextprotocol/server-postgres` is archived and had a read-only bypass; avoid it.

## To decide

- Which candidate, after trying it against the real schema (including the `news` and `bot` schemas).
- Whether any write access is wanted at all; the default is none.
