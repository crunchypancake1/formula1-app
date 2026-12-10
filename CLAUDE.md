# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

F1 26 UDP telemetry capture, a live session dashboard, a Discord bot, and a
Discord-backed OIDC wrapper that fronts the site with Cloudflare Access.

| Component | Runs on | Path | Language |
|---|---|---|---|
| Listener | Local Docker | `listener/` | Python |
| Database schema | Local Docker (TimescaleDB / Postgres 16) | `schema/` | SQL |
| Live dashboard | Cloudflare Workers | `web/` | TypeScript (Hono) |
| Discord bot | Cloudflare Workers | `bot/` | TypeScript (Hono) |
| Access OIDC wrapper | Cloudflare Workers | `auth/` | TypeScript (Hono) |
| Race report writer | Cloudflare Workers + Workflows | `news/` | TypeScript |
| Shared DB layer | npm workspace (`@f1/db`) | `packages/db/` | TypeScript |

The listener captures UDP telemetry from the game and writes it to a local
PostgreSQL/TimescaleDB instance. `web` and `bot` read that same database
through Hyperdrive over a Cloudflare Tunnel (see `DEPLOYMENT.md` for the
tunnel/VPC service/TLS setup — that part is infrastructure, not app code, and
rarely needs touching). `auth` talks only to Discord and Access; it has no
database binding.

**UDP format is 2026-only.** `packets/packet_header.py::validate_packet_header`
rejects anything where `packet_format != 2026` or `game_year != 26`. There is
no F1 25 back-compat and none is planned — don't add dual-format branching.

## Commands

### Listener (Python, `listener/`)

```bash
cd listener
source .venv/bin/activate        # venv already exists in the repo
export POSTGRES_PASSWORD=$(grep '^POSTGRES_PASSWORD=' ../.env | cut -d= -f2-)

pytest                           # full suite (~260 tests)
pytest tests/test_dispatcher.py  # single file
pytest tests/test_dispatcher.py::test_name  # single test
pytest -k car_frame              # by keyword

pyright                          # type check (pyrightconfig.json scopes to source dirs, excludes tests/)
```

**The whole suite needs a live Postgres, pure tests included.**
`tests/conftest.py` connects to `localhost:7005` (override with
`POSTGRES_HOST`/`POSTGRES_PORT`/`POSTGRES_DB`/`POSTGRES_PASSWORD`, which
defaults to `postgres` and is wrong for the compose stack). Its
`cleanup_test_data` fixture is session-scoped and `autouse=True`, so when the
connection fails *every* test skips — the parser and service tests that use
`tests/mock_repo.py` never reach their own code. Any skip count is a red flag:
a green run of all-skips is indistinguishable from a passing one. Start the
stack with `docker compose up -d` and expect 0 skipped.

`tests/scenario.py` and `tests/qualifying_scenario.py` build full binary packet
sequences via `tests/packet_builder/` and drive them through the real
dispatcher into the database. The race scenario deliberately includes drivers
with Your Telemetry set to Restricted (`scenario.RESTRICTED_CAR_INDICES`) so
the withheld-data paths are covered end to end. `tests/factories.py` builds the
real packet dataclasses for service tests — use it rather than hand-rolled
`SimpleNamespace` stand-ins, which silently drift from the parsers.

### Workers and shared package (TypeScript: `web/`, `bot/`, `auth/`, `news/`, `packages/db/`)

npm workspaces — run `npm install` at the repo root. Same scripts in all five
(`packages/db` has no dev/deploy):

```bash
npm run dev         # wrangler dev
npm test            # vitest run
npm run typecheck   # tsc --noEmit
npm run deploy      # wrangler deploy — see below, not the normal path
```

From the repo root, `npm test --workspaces` / `npm run typecheck --workspaces`
run all five; `--workspace=bot` picks one.

`web`, `bot` and `auth` use `@cloudflare/vitest-pool-workers`, so their tests run
inside the actual Workers runtime; `news` and `packages/db` are plain vitest on Node.

`web`'s server source is in `worker/`, not `src/` — `bot` and `auth` use `src/`.
Its browser code is TypeScript under `web/client/`, bundled by `web/build.mjs`
(esbuild, run by Wrangler's `build.command` on `wrangler dev` and `wrangler
deploy`) into the gitignored `web/public/build/`; `web/shared/` holds the API
types and pure logic both sides import. `npm run typecheck` checks the worker
and, with `-p client`, the DOM-side code.

### Local stack (Postgres + listener)

```bash
cp .env.example .env    # set POSTGRES_PASSWORD
docker compose up -d
```

`listener` container runs `schema/run_schema.py` (applies SQL in FK order)
then `main.py` on startup. Postgres is published on host port 7005, UDP
listener on 20777→9999.

Compose pulls the listener image published to GHCR by
`.github/workflows/listener-image.yml` (any push to `master` touching
`listener/` or `schema/` rebuilds it). **Local listener changes need
`docker compose up -d --build`** — a plain `up -d` runs the last published
image, not your working tree. `LISTENER_IMAGE` overrides the tag.

## Deployment

Everything ships from a push to `master`. Never run `wrangler deploy` /
`npm run deploy` by hand: it puts a version live outside the pipeline.

- **Workers** — `formula1-web`, `-bot`, `-auth` and `-news` each have their own
  Workers Builds connection (root directory = the package, build `npm install`,
  deploy `npx wrangler deploy`). Their watch paths are `*`, so every push
  redeploys all four, docs-only commits included. Builds run no tests, so run
  `npm test --workspaces` and `npm run typecheck --workspaces` before pushing.
- **Listener** — `.github/workflows/listener-image.yml` publishes
  `ghcr.io/<owner>/formula1-app/listener:{latest,sha-<short>}` when a push
  touches `listener/` or `schema/`. Nothing rolls it out: the host runs it after
  `docker compose pull && docker compose up -d`, which also re-applies the schema.
- **Cloudflare-side resources** (Tunnel, VPC service, Hyperdrive, Secrets Store
  entries, Access application and IdP, AI Gateway) are created once by hand and
  referenced by id from `wrangler.jsonc`; `DEPLOYMENT.md` lists them and the
  manual setup order.

To check a deploy, read the build for the pushed commit and then hit the health
endpoints (`/api/health`, `/bot/health`).

### Tools: MCP servers over `wrangler` and `gh`

- **Cloudflare** — use the Cloudflare MCP server for anything about deployed
  state: `search` the API spec, then `execute`. That covers Workers Builds
  history and logs (`/accounts/{id}/builds/workers/{worker_tag}/builds`; the tag
  comes from `GET /workers/scripts`), Worker settings and bindings, KV keys,
  Hyperdrive, Access apps and identity providers, Workflow instances, AI Gateway
  logs. Use its `docs` tool for product questions. Keep `wrangler` for local
  work (`dev`, tests). Its login is interactive and the local token lacks the
  Workers Routes permission, so it is not a way to inspect or change the account.
- **GitHub** — use the GitHub MCP server for PRs, issues, commits and remote
  file reads; `git` for local commits and pushes. Fall back to `gh` only for
  what the MCP server lacks, such as Actions runs (`gh run list --workflow
  listener-image.yml`).

## Architecture

### Listener packet flow

`server.py` (UDP socket) → `dispatcher.py` (`PacketDispatcher.handle_packet`)
→ per-packet-ID routing → `services/*.py` → `database/repositories/*.py` →
Postgres.

**The receive loop only enqueues.** `server.py` reads datagrams onto a bounded
queue and a single worker thread runs `handle_packet`; parsing and its writes
take long enough that doing them inline lets the socket's receive buffer
overflow, and the kernel then drops whole packets rather than delaying them.
Keep the loop free of anything that can block. For the same reason the
connection pool sets `synchronous_commit=off` (`database/client.py`) — each
frame is its own small transaction, so an fsync per commit is the listener's
throughput ceiling. See `DEPLOYMENT.md` for the host `net.core.rmem_max` the
socket size depends on.

Key dispatcher behaviors, all in `dispatcher.py`:

- **Session gating**: packet ID 1 (Session) establishes a session as known;
  everything else (except Lobby Info, ID 9) is dropped until the session's
  Participants packet (ID 4) has built a `car_index → user_id` map.
  Session types `{0, 18}` (unknown, time trial) are excluded entirely.
- **Body-size validation**: `packet_header.EXPECTED_BODY_SIZE` gives exact
  sizes per packet ID; IDs 8/9/11 (`VARIABLE_LENGTH_PACKET_IDS`) are
  car/entry-count dependent and validated as upper bounds instead. Mismatches
  are dropped and logged once per `(session_uid, packet_id)`.
- **Frame buffering**: packets 0 (Motion), 2 (Lap Data), 6 (Telemetry), 7
  (Car Status), 10 (Car Damage), and 16 (Telemetry 2) all describe the same
  simulation tick and are combined into one `car_frame` row. `FrameBuffer`
  (`frame_buffer.py`) keys them by `(session_uid, overall_frame_identifier)`
  and flushes on the next frame's arrival, on session end (`SEND` event), or
  on a periodic stale-frame sweep. Packet 13 (Motion Ex) is player-only and
  writes immediately, unbuffered, except while the player's car is in the garage or out of the
  race (a retired player spectating gets junk Motion Ex).
- **Frame timestamps are derived, not wall-clock.** `sessions.session_start_utc`
  is written as `NOW() - m_sessionTime` on the first Session packet; every frame
  row's `timestamp` is `session_start_utc + session_time`. That is what makes the
  `(timestamp, session_uid, user_id, overall_frame_identifier)` primary keys
  actually de-duplicate a frame that arrives twice. Don't reach for
  `clock_timestamp()` in these tables — it silently defeats the key.
- **The anchor moves when `m_sessionTime` restarts.** Online races run the
  formation lap under the race's session UID with `m_sessionTime` counting from
  0, then restart it at 0 on the grid. `_observe_session_time` sees any
  packet's session time drop below 5 s and has `SessionService.reanchor` move
  `session_start_utc` to `NOW() - m_sessionTime`. Formation-lap rows
  (timeline, nothing else) then sit before the anchor and fall outside every
  `timestamp >= session_start_utc` read. Without this, every race row is
  timestamped minutes early and the Workers' liveness checks read the race as
  stale. A flashback resets the tracked time so it is never mistaken for this.
- **Race gating**: a race records no `car_frame` or Motion Ex rows until the
  dispatcher sees the race start — `LGOT` (lights out), the formation-lap
  `SCAR(3, 3)`, or the backstop of any car reaching lap 2. All three matter:
  relying on `SCAR` alone discards an entire race whenever formation laps are off.
- **`SEND` ends frame capture.** After it, frame packets (0, 2, 6, 7, 10, 13,
  16) are dropped — the game can keep sending under the same UID with reset
  frame identifiers. Classification, session history and events still flow;
  the final classification typically arrives ~30 s after the last frame.
- **RTMT is unconfirmed until Lap Data agrees.** The game sends spurious
  retirements (`BLACK_FLAGGED` on the formation lap for cars that race on, with
  Lap Data briefly agreeing; `FINISHED` when a driver quits). The dispatcher
  holds each one for 5 s of wall-clock time — not `m_sessionTime`, which
  restarts on the grid — and writes it only if the car's `result_status` is
  still outside active/finished at the end. RTMTs from before the race start
  stay held until it. On `SEND`, held ones whose car was last seen out are
  written.
- **Flashbacks**: `FLBK` rewinds `m_sessionTime` but not
  `m_overallFrameIdentifier`, so the dispatcher deletes frame rows above the
  rewind point and records the event in `telemetry.events_flashbacks`. Without
  that, the undone run stays in the database as a duplicate lap.
- **Row shape is defined once.** `database/repositories/car_frame.py` owns
  `CAR_FRAME_COLUMNS`; the INSERT and the service's field lookups are both
  derived from it (`COLUMN_INDEX`). Add a column there, not by counting
  placeholders.
- **Lap completion detection**: `_check_lap_completions` fires on the frame
  where a car's `m_lastLapTimeInMS` changes to a new non-zero value (skipping
  cars in the garage; other players' cars report `driver_status` "in lap" for
  most of an online race, so it is otherwise ignored). The completed lap's
  number, sectors 1/2 and validity come from the *previous* frame; sector 3 is
  the lap time minus the other two (within 2 ms of the game's). It cannot key on
  `current_lap_num`: that stays put when a car takes the flag, so the final lap
  never increments it. The first frame per car only seeds the state. Each
  completion writes a `laps` row (`insert_lap_if_absent`, never overwriting) and
  triggers the car-setup and tyre-set snapshots. Session History rows overwrite
  these, so the game's version wins whenever it arrives.
- **Derived race classification**: a retired player gets no Final Classification
  or bulk Session History re-send. 60 s of wall-clock time after `SEND` on a
  race session with no classification processed, `FinalClassificationService.
  derive_race_classification` backfills missing laps from `car_frame` (the same
  rule, as SQL), then builds `race_classification` rows from each car's last
  frame (`source = 'derived'`, `game_points` NULL, `total_race_time` NULL unless
  every lap is stored). It never overwrites; a late real classification replaces
  derived rows (`source = 'game'`). The 60 s clock is checked by
  `PacketDispatcher.on_idle`, which `server.py`'s worker calls after a second
  with no packets (the receive loop still only enqueues), and at each packet.
  `main.py` runs the same derivation at start for ended races with none.
- **Restricted telemetry**: some fields are only visible for the player's own
  car, or hidden entirely depending on a driver's telemetry privacy setting
  (see the `f1-udp-telemetry` skill for exact per-field rules). Restricted
  car indices come from `ParticipantsService.get_restricted_indices`.
  **Never store zero-filled rows for player-only or restricted data** — if a
  field isn't available for a car, its row should be omitted or the column
  left `NULL`, not written as `0`. In practice: Car Status fuel/ERS/brake-bias
  are NULLed per car, the whole `car_frame_damage` row is skipped, Tyre Sets
  are skipped, and an all-zero Car Setup is never persisted.
- **Anonymous drivers**: with online names off the game sends a generic name.
  `ParticipantsService` reuses the same car and number from earlier in the
  weekend, then the one past driver with the same nationality, race number and
  platform, and only then mints a new `Player N` user.
- **Lobby Info** carries session UID 0, so `LobbyInfoService` caches the latest
  roster and writes it under the next session to start.

Each `packets/*.py` module owns `struct.unpack` binary layouts for one packet
type; each `services/*.py` module owns the business logic (validation,
enum resolution, restricted-field handling) for turning an unpacked packet
into repository calls; each `database/repositories/*.py` owns the SQL for one
table. `enums/` mirrors the game's integer enum tables (teams, tracks,
tyre compounds, etc.) via `safe_enum_name` (`database/repositories/base.py`)
so unrecognized values degrade to a logged warning instead of a crash.

**`car_frame` is the exception: it stores enum codes, not names.** Its eleven
enum columns (`sector`, `pit_status`, `driver_status`, `result_status`, four
`surface_type_*`, both tyre compounds, `vehicle_fia_flags`) are SMALLINT holding
the game's raw integer — ~66 bytes a row cheaper than the resolved names, which
matters only on this table. `services/car_frame.py` therefore does *not* call
`safe_enum_name`; `packages/db/src/enums.ts` resolves the codes on read via
`enumFromCode`, applying the same `UNKNOWN_<n>` degradation. Every other table
keeps resolved names so ad-hoc SQL stays readable.

Do not "fix" this by introducing a native PostgreSQL `ENUM` type. An unknown
value must never fail a write, and an enum would reject a member added by a game
patch outright — an integer column stores anything the game sends.

### Schema (`schema/`)

`schema/run_schema.py` applies `.sql` files in explicit FK-dependency order
(`SCHEMA_EXECUTION_ORDER`) — `identity.*` first, then `telemetry.*`, then
`bot.*` (the bot's Discord bookkeeping: `discord_session_messages`). When adding a table with a new FK dependency, add
it to that list in dependency order, don't rely on filename sorting.

No database has been deployed yet, so **there is no migration path and none is
wanted**: each `.sql` file is the whole current definition of its table. Change
the `CREATE TABLE` in place rather than appending `ALTER TABLE`, and recreate
the database.

`telemetry.sessions` holds the session's static configuration;
`telemetry.session_timeline` holds everything that changes while it runs
(weather, safety car, period counters, marshal-zone flags, pit window).
`telemetry.tracks` is track-static only — marshal zone *positions* live there,
their *flags* do not.

Unknown enum values must never block collection. `safe_enum_name` degrades to
`UNKNOWN_<value>`, and `EntriesRepository.ensure_teams` inserts any unseen
`team_id` before the roster references it — a team added by a game patch would
otherwise fail the FK and take the whole session's roster with it.

**Indexes are deliberately sparse.** A `(session_uid)` index is a prefix of
almost every table's primary key, so adding one buys nothing and costs write
throughput on a table taking hundreds of rows a second. Before adding an index,
check whether the PK or an existing UNIQUE already leads with those columns; the
`.sql` files carry a comment where one was deliberately left out.

**Hypertable queries must bound `timestamp`.** It is the partitioning column on
`car_frame`, `car_frame_damage`, `car_frame_motion_ex` and `session_timeline`, so
a query naming only `session_uid` cannot exclude chunks and opens every chunk in
the table — the whole history, on every call. `sessions.session_start_utc` is
always available as the lower bound; `RepositoryBase._delete_frames_after` shows
the pattern for the flashback DELETEs.

### Workers

`web` and `bot` are thin Hono apps sharing `packages/db` (`@f1/db`): connection setup,
typed row models for every telemetry table, enum types mirroring
`listener/enums/`, and the schema health probe. `connect()` uses the
`HYPERDRIVE` binding (`postgres` npm package, `fetch_types: false` since
Hyperdrive can't cache the type-introspection query — the consequence is
BIGINT columns arrive as strings, which is why every lap and sector time is
INTEGER; the columns left as BIGINT are raw bit fields, not durations).
Hyperdrive caching itself
is disabled project-wide (see `DEPLOYMENT.md`) because the live view needs
fresh car positions on every poll, not cached rows.

Each keeps its SQL in `queries/`, one file per subject area — `web/worker/queries/`
(sessions, timeline, tracks, entries, `live` for the leaderboard, `feed` for the
race-director stream) and `bot/src/queries/` (sessions, timeline, tracks, entries,
drivers, laps, results, `discordState` for the `bot.*` tables). Query layers are
tested and typed against the F1 26 schema.

The dashboard is a static shell (`web/worker/dashboard.ts`) that
`web/client/dashboard/` fills from `GET /api/live` every 3 s, with
`GET /api/positions` every second for the map. `/api/live` returns the timing
tower already ordered: `web/worker/queries/live.ts` reads the whole roster with
each car's newest frame, and `web/worker/board.ts` (`buildBoard`) orders it. In
a race, running cars sort by game position and a car that stopped sending
frames (or retired) drops below them as `out`; in qualifying and practice cars
sort by best lap and a silent car is `pit`. A car is stale when its newest frame
trails the session's newest frame by `STALE_MS` — compared against the frames,
not `NOW()`, because frame timestamps are derived from the session anchor.
Drivers an earlier qualifying segment eliminated are dropped using that
segment's `qualifying_classification`. Lapped cars come from `total_distance`
over the track length. A session is `live` while `session_timeline` is still
being written — `LIVE_THRESHOLD_MS` (60s) in `web/worker/sessionState.ts`,
mirrored by `STALE_THRESHOLD_MS` in `bot/src/index.ts`; change one and change
the other. Once the `SEND` race-control event exists the state is `ended` and
stays visible for `FINISHED_VISIBLE_MS`; the response then carries the
classification (the game's, the listener's derived one, or a provisional one
from last frames — `provisionalResults` in `@f1/db`).

The Race Director feed (`queries/feed.ts`) returns structured items — driver,
headline, detail, chip, icon — ordered by session time then frame, because the
`SEND` row carries a lower frame identifier than the frames before it.

`/me` is a second shell (`web/worker/personalView.ts`, `web/client/me/`, polling
`GET /api/me`) for a signed-in driver's own race. `/api/me` reuses the ordered
board: it returns the driver's row, a `meState` (`waiting`, `racing`, `pit`,
`retired`, `finished`, `ended`) that picks the layout, the cars either side among
those still running, tyre sets and per-corner wear (only while racing, and only
with Your Telemetry public), and the driver's line from the classification once
there is one. `web/worker/access.ts` reads the viewer's Discord id out of
the Access JWT assertion's `custom.discord_id` claim (see `DEPLOYMENT.md` for
the Cloudflare-side OIDC-claims configuration this depends on).
`web/worker/matching.ts` fuzzy-matches that viewer against the live session's
roster on every request — scoring both the Discord handle and the server
nickname (from `bot`'s `BOT_STATE` KV roster) against each driver name — and
`web/worker/viewer.ts` returns the confident winner or nothing. Nothing is
persisted: there is no link stored anywhere, and `identity.users` is never
written from `web`. A confident match just means the dashboard shows a
"Your race →" button and `/me` renders that driver's data; anything short of
confident means no button and no picker.

`bot` is served from a path-scoped Workers Route (`f1.crunchypancake.com/bot*`)
rather than its own subdomain, sharing the hostname with `web` and `auth`.
**Routes with a path pattern don't strip the prefix**, so every handler path in
`bot/src/index.ts` starts with `/bot` — the health check is `/bot/health`, not
`/health`. The same applies to `auth` on `/auth*`.

**Access protects the `formula1-web` Worker, not the hostname.** The Access
application's destination is that Worker, so requests the `/bot*` and `/auth*`
routes send to the other Workers never meet a login. Discord's interaction
webhooks and the OIDC endpoints depend on that. Moving either path into `web`
would put it behind Access.

The bot talks to Discord in both directions. Outbound is the cron tick
(`discord/client.ts`, REST only, no gateway). Inbound is
`POST /bot/interactions` (slash commands, components, modals) and
`POST /bot/events` (webhook events), both Ed25519-verified against
`DISCORD_PUBLIC_KEY` by `discord/verify.ts` before the body is parsed. Adding a
command means adding one object to `COMMANDS` in `discord/commands.ts` — the
cron tick re-registers the set with Discord whenever its hash changes, and
`dispatchInteraction` routes to it. **Anything that queries Postgres must set
`deferred: true`**: Discord fails an interaction with no response inside 3s,
which Hyperdrive-over-tunnel does not reliably beat.

**Discord bookkeeping lives in KV (`BOT_STATE`), not Postgres** — the
registered-command fingerprint (`discord/commands.ts`), the guild roster
(`discord/memberStore.ts`) and the session channel id (`discord/channelStore.ts`).
It is small, slow-moving, and unrelated to telemetry; clearing the namespace just
makes the next tick rebuild them. Session-card message ids do belong in Postgres
(`bot.discord_session_messages`), since they join against sessions.

The bot owns one persistent `active-session` channel. A live session clears it
and posts that session's card; the card is finalized when the session ends, and
five minutes later the channel is cleared again to a "No active session"
message. Race history is shown elsewhere, so nothing is archived in Discord.
A session that ends without the game's final classification (the host left
before the results screen) gets a *Provisional* card built from each driver's
last frame (`provisionalResults` in `bot/src/queries/results.ts`).

The cron tick runs each piece through `step()`, which logs a failure instead of
propagating it. The pieces are independent, and one try/catch around the whole
tick meant the first thrower silently cancelled the rest — a missing table in
the role step once took session cards down with it.

`auth` is a standalone OIDC provider that lets Cloudflare Access authenticate
against Discord: Access redirects to `/auth/authorize`, `auth` bounces the user
through Discord OAuth, checks guild membership, and mints an ES256 id token
(`jose`, key in the Secrets Store). It shares no code with `web`/`bot` — no
`@f1/db`, no `nodejs_compat`, no database — so treat it as a separate app that
happens to live in the same repo. It does share `bot`'s `BOT_STATE` KV
namespace binding, read-only: `auth/src/members.ts` checks membership against
the roster `bot`'s cron tick snapshots there (`bot/src/discord/memberStore.ts`),
only as fresh as the last cron tick (up to ~1 minute).

### News

`news` writes one race report per main race (`RACE`, `RACE_2`, `RACE_3` of a
network game). It has no route: a per-minute cron polls Postgres for a race whose
`SEND` event is 3 minutes to 24 hours old, that has a `race_classification`, and no
`news.articles` row. Inserting that row is the dedupe; only the tick that inserts it
creates the `race-article` Workflow instance. The Workflow runs `generate`
(`news/src/generate/`, the contract is `news/src/contract.ts`) and then upserts the
article by `session_uid` as `published`; a failure marks the row `failed`, which the
site never shows. `generate` builds a dossier of
facts in code (results, laps led, battles, per-driver incident roll-ups of collisions by
pair, penalties with their cause, overtakes, lap-1 and lowest/highest positions), ranks
storylines, and has `PLANNER_MODEL` outline the report; `WRITER_MODEL` writes it citing
fact ids. Code checks numbers sentence by sentence against the cited facts, then
`PLANNER_MODEL` verifies each sentence against its facts and the flagged ones go back for
a single revision; whatever is still flagged afterwards is removed. The article body is a restricted markdown subset
(`web/worker/markdown.ts`), and the result table on the page comes from
`race_classification`, not from the model. `web` reads `news.articles` directly for
`/news` and `/news/:slug`. `bot`'s tick posts an embed for each published, unannounced
article to `DISCORD_NEWS_CHANNEL_ID` and then sets `announced_at`. `news.articles` is
not in the schema health probe, so `web` and `bot` stay healthy without the news Worker.
