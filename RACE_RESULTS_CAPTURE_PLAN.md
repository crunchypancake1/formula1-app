# Race results capture plan — written 2026-12-06

Executable without further input: every decision below is made. Scope is how
race results are **captured and stored** by the listener. Display (bot cards,
`/results`, dashboard) is out of scope — consumers keep reading
`telemetry.race_classification` and `telemetry.laps` and simply get better data.

## Why

The first league race on the audited code (2026-12-06, Yas Marina, session
`2354821868114946704`) ended with **no Final Classification stored**:

- The user retired on lap 7 and stayed in the session (spectating) until the
  post-race lobby. The game sent nothing after `SEND` (21:32:57 UTC) although
  lapped cars were still finishing; the next packets were Lobby Info (ID 9,
  UID 0, `session_time` frozen at the race's 5244.63) at ~2 Hz.
- In both qualifying sessions that night (user not retired) Final
  Classification arrived 13–18 s after `SEND` and was re-sent every 5 s.
- Working assumption: **a retired player receives no results telemetry** — no
  Final Classification and none of the bulk Session History re-send that
  follows it. So every race must still end with a stored result.

Second loss: lap rows come only from Session History (packet 11, one car per
packet) plus the bulk re-send after the classification. Without the re-send,
laps completed in the last seconds before `SEND` are never stored — tonight
**fox20072203's lap 57**.

## Facts established from tonight's data (verified; don't re-derive)

- At the flag `current_lap_num` **does not increment past `total_laps`**. The
  winner finished lap 58 and still shows 58; a lapped car taking the flag shows
  the next lap number but completed one fewer (elche76_ shows 58, completed 57).
  The dispatcher's current trigger (`_check_lap_completions`, fires on a
  `current_lap_num` increment) therefore **never fires for a lap that ends at
  the flag**.
- **Lap completion rule (validated against all 928 stored race laps, 19
  drivers, zero mismatches):** a lap is completed on the frame where
  `m_lastLapTimeInMS` changes from its previous value (0 before the first lap
  counts as a value) to a new non-zero value. The completed lap's
  - number = the **previous** frame's `current_lap_num`;
  - time = the new `m_lastLapTimeInMS`;
  - sector 1 / sector 2 = the previous frame's sector times (exact match);
  - validity = not the previous frame's `m_currentLapInvalid` (exact match);
  - sector 3 = time − s1 − s2. The game's own sector 3 differs from this by
    0–2 ms (rounding: 160 laps 0, 611 laps 1, 157 laps 2). Accepted; Session
    History overwrites it whenever it arrives.
  Applied to stored frames it reproduces every stored lap and adds fox's lap 57.
- `car_frame` stores `last_lap_time_ms` as NULL when the packet value is 0.
- After a car finishes/retires its `result_status` is 3 / 7; `car_frame` rows
  exist up to then. Final-frame positions were unique 1–19.
- `car_frame` already has per frame: `position`, `current_lap_num`,
  `last_lap_time_ms`, `sector1_time_ms`, `sector2_time_ms`,
  `current_lap_invalid`, `grid_position`, `num_pit_stops`,
  `penalties_seconds`, `result_status` (raw codes — CLAUDE.md, "car_frame is
  the exception").
- `telemetry.tyre_stints` stores compound **names**;
  `race_classification.tyre_stints_*` store **SMALLINT codes**.
- Penalty rows in `events_penalties` tonight: `penalty_type` WARNING (most),
  TIME_PENALTY, STOP_GO.

## Decisions (made by the user, 2026-12-06)

- Schema changes are **in-place `CREATE TABLE` edits only** — no `ALTER TABLE`,
  no migration. The user resets the database themselves after the fixes land
  for a new test, so tonight's data is not backfilled and does not need to be
  preserved.
- **Don't touch the live stack** (`f1_app` database, `f1_listener` container).
  Don't pull/restart the listener: the new image writes a column the current
  database doesn't have; it starts working when the user resets.
- Derived results cover **race sessions only** (`RACE_SESSION_TYPES`).
  Qualifying classifications arrived fine; a quali without one stays without.
- Laps from Lap Data apply to **every session type** the dispatcher records
  frames for.

## Change 1 — lap rows from Lap Data at the moment of completion

`listener/dispatcher.py`, `_check_lap_completions` and `_flush_frame`.

1. Per `(session_uid, user_id)` keep the previous frame's `last_lap_time_ms`,
   `current_lap_num`, sector 1/2 (use `_split_time_ms` from
   `services/car_frame.py` on the minutes/ms parts) and `current_lap_invalid`.
   The first frame seen for a car only seeds this state; it never fires.
2. Fire a completion with the rule above. **Replace** the `current_lap_num`
   increment trigger with this one, keeping the existing car-setup and
   tyre-set `on_lap_complete` notifications on it (completed lap number = the
   previous frame's `current_lap_num`, the same value they get today) — so they
   now also fire for the final lap.
3. On completion, write a `telemetry.laps` row through a new
   `LapsRepository.insert_lap_if_absent` (`ON CONFLICT DO NOTHING`). Keep
   `upsert_laps_batch` (Session History) as is: it overwrites, so the
   authoritative Session History row always wins, before or after. Sector
   valid flags = `is_valid` (Lap Data has no per-sector flags). Sector 3 NULL
   if s1 or s2 is missing or the difference is ≤ 0.
4. Existing gating still applies: race-start gating (`race_started`), the
   garage skip, and `SEND` (frames after it are dropped — Change 2's frame
   backfill covers laps that complete before `SEND`). On a flashback
   (`_handle_flashback`) clear the per-car state for that session so the next
   frame re-seeds.

## Change 2 — derived race classification when the game sends none

### Schema (`schema/telemetry/race_classification.sql`, in place)

- Add `source VARCHAR(10) NOT NULL DEFAULT 'game'` with
  `CHECK (source IN ('game', 'derived'))`.
- `total_race_time FLOAT` becomes nullable (derived rows may lack it).
- Update the header comment (one line on what `source` means). Add the column
  to `packages/db/src/schema.ts`'s race classification row type.

### Trigger

- On `SEND` for a race session, record `(session_uid, time.monotonic())` in a
  pending map on the dispatcher.
- `_DERIVED_CLASSIFICATION_DELAY = 60.0` seconds later, if
  `FinalClassificationService` has not processed that session, derive.
- The game is silent in the failure case, so this must not depend on packets:
  in `server.py`'s `_process_packets`, use `packets.get(timeout=1.0)` and on
  `queue.Empty` call a new `PacketDispatcher.on_idle()`; `handle_packet` also
  calls it. `on_idle` takes the dispatcher lock and runs due derivations.
  Keep the receive loop untouched (CLAUDE.md: it only enqueues).
- Restart safety: at listener start (`main.py`, after the dispatcher is built),
  derive for every race session that has a `SEND` row in
  `telemetry.events_race_control` created more than 60 s ago and no
  `race_classification` rows.

### Derivation (new methods on `FinalClassificationRepository` + service)

All `car_frame` reads bound by `timestamp >= sessions.session_start_utc`
(hypertable rule in CLAUDE.md).

1. **Frame backfill of laps first:** apply the lap completion rule as SQL over
   the session's `car_frame` rows (window `LAG` per `user_id` ordered by
   `overall_frame_identifier`; NULL `last_lap_time_ms` = 0; skip each car's
   first frame) and insert missing `laps` rows `ON CONFLICT DO NOTHING`. This
   recovers laps lost before `SEND` without in-memory state.
2. Per `telemetry.entries` user, the last `car_frame` row (DISTINCT ON user
   ORDER BY `overall_frame_identifier` DESC) → `result_status`, `position`,
   `grid_position`, `num_pit_stops`, `penalties_seconds`. Users with no frame
   are skipped.
3. `num_laps` = count of the car's `laps` rows; `best_lap_time_ms` = min valid
   `lap_time_ms`; `total_race_time` = sum of lap times in seconds when rows
   exist for every lap 1..`num_laps`, else NULL.
4. `penalties_time` = last-frame `penalties_seconds`; `num_penalties` = count
   of the car's `events_penalties` rows whose `penalty_type` is not `WARNING`.
5. Tyre stints from `tyre_stints` ordered by `stint_number`: names mapped back
   to codes with the listener's tyre compound enums (`UNKNOWN_<n>` → `n`);
   `tyre_stints_end_laps` from `end_lap` (NULL stays NULL, as the game path
   stores 255); `num_tyre_stints` = count. No stints → empty arrays, 0.
6. `result_status` stored as the enum **name** via `safe_enum_name`, as the
   game path does. `result_reason` = the car's latest
   `events_retirements.reason` only when its final status is not active (2) or
   finished (3); otherwise NULL.
7. `position`: order by (status in {2, 3} first, `num_laps` DESC, last-frame
   `position`) and number 1..N.
8. `game_points` NULL, `source` = `'derived'`.
9. Insert `ON CONFLICT DO NOTHING`. The game path
   (`insert_race_classification_batch`) keeps `ON CONFLICT DO UPDATE` and sets
   `source = 'game'`, so a late real classification replaces derived rows.
   Log one INFO line: `Session %s: no Final Classification — derived %d
   results`.

## Tests

The listener suite needs Postgres (CLAUDE.md). **Never run it against the live
`f1_app` database** — use a scratch one in the same container:

```bash
cd /home/crunchypancake/projects/formula1-app
export POSTGRES_PASSWORD=$(grep '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)
PSQL="docker exec -i -e PGPASSWORD=$POSTGRES_PASSWORD f1_postgres psql -U postgres"
$PSQL -c "create database f1_test" && $PSQL -d f1_test -c "create extension if not exists timescaledb"
POSTGRES_PORT=7005 POSTGRES_DB=f1_test listener/.venv/bin/python schema/run_schema.py
cd listener && POSTGRES_PORT=7005 POSTGRES_DB=f1_test .venv/bin/pytest -q   # expect 0 skipped
$PSQL -c "drop database f1_test"   # when done
```

Re-create `f1_test` after any schema edit. Also run `pyright` (listener) and
`npm run typecheck --workspaces` / `npm test --workspaces` (for the
`packages/db` type change).

Cases to add (packet builders in `tests/packet_builder/`, mocks via
`tests/mock_repo.py`, scenario via `tests/scenario.py`):

- Lap completion: a normal lap; the winner's final lap at the flag with no
  `current_lap_num` increment; a lapped car taking the flag (lap number = the
  previous frame's lap, no double count); the first frame only seeds; a Session
  History row is not overwritten by a Lap Data write and does overwrite one.
- Setup / tyre-set notifications still fire once per lap, now including the
  final lap (adjust existing tests that assumed the increment trigger).
- Derived classification: a race scenario variant where the player retires and
  no Final Classification is ever sent → derived rows after `on_idle` passes
  the deadline (inject the clock the way `TestRetirementConfirmation` does via
  `dispatcher._clock`), with correct order, laps, status/reason, stints; a real
  classification afterwards replaces them (`source = 'game'`); a race whose
  classification arrives never gets derived rows; a qualifying session never
  derives.
- Frame backfill inserts a lap present only in `car_frame` and leaves existing
  rows untouched.
- Startup pass derives for an ended race with no classification and skips one
  that has it.

Optional read-only cross-check while the live database still holds tonight's
data: run the derivation's SELECTs (no inserts) against `f1_app` for session
`2354821868114946704` — expect 19 drivers, fox20072203 with 57 laps, the three
retired drivers (Crunchypancake1, Tobyasz11, Sir_Ibbo) last, and the six
spurious formation-lap retirements not used as reasons for cars that finished.

## Docs

Update CLAUDE.md's listener section: the lap completion trigger
(`m_lastLapTimeInMS`, why not `current_lap_num`), laps written from Lap Data
then overwritten by Session History, the derived classification (trigger,
`source`, startup pass, idle tick in `server.py`), and the working assumption
that a retired player gets no classification. State current behaviour only
(see the user's global instructions on docs).

## Ship

Commit and push to `master` (GHCR rebuilds the listener image; Workers Builds
redeploys, harmless). Don't pull or restart the listener and don't touch the
live database — the user resets the database themselves for the next test
(`docker compose down -v && docker compose pull && docker compose up -d`).
Finish by telling the user that, plus what to check after their next race:
the log line for derived results if they retire, and `source` on
`race_classification`.
