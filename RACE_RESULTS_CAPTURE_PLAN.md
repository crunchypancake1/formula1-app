# Race results capture plan — written 2026-12-06

Scope: how race results are **captured and stored** by the listener. Display
(bot cards, `/results`, dashboard) is out of scope; consumers keep reading
`telemetry.race_classification` and `telemetry.laps` and get better data.

## Why

The first league race on the audited code (2026-12-06, Yas Marina, session
`2354821868114946704`) ended with **no Final Classification stored**:

- The user retired on lap 7 and *stayed in the session* (spectating) until the
  post-race lobby. The game sent nothing at all after `SEND` (21:32:57 UTC),
  even though lapped cars were still finishing; the next packets were Lobby Info
  (ID 9, UID 0, `session_time` frozen at the race's 5244.63) at ~2 Hz.
- In both qualifying sessions the same night (user still in the session, not
  retired) Final Classification arrived 13–18 s after `SEND` and was re-sent
  every 5 s.
- Working assumption: **a player who has retired receives no results telemetry**
  — no Final Classification and none of the bulk Session History re-send that
  follows it. One data point; historical data can't confirm it (the user always
  quit right after retiring before tonight). Any race the user doesn't finish
  must therefore still end with a stored result.

A second, related loss: lap rows come only from Session History (packet 11),
which cycles one car per packet, plus the bulk re-send after the
classification. Without the re-send, laps completed in the last seconds are
never stored. Tonight that was **fox20072203's lap 57** (final frame
`last_lap_time_ms` 92797 ≠ last stored lap 56 at 90922).

## Facts established from tonight's data (don't re-derive)

- At the flag `current_lap_num` **does not increment past `total_laps`**. The
  winner finished lap 58 and still shows 58. A lapped car that takes the flag
  shows the *next* lap number but has completed one fewer (elche76_: shows 58,
  completed 57; Skid-Solo-1: shows 57, completed 56). So `current_lap_num` alone
  cannot give laps completed, and the dispatcher's current lap-completion
  detection (`_check_lap_completions`, increments only) **misses every final
  lap that ends at the flag**.
- The reliable completion signal is `last_lap_time_ms` changing: it updates
  exactly when a lap is completed, including the final one.
- After a car finishes or retires, its Lap Data `result_status` is 3 / 7 and
  `car_frame` rows exist up to that point (retired user's last frame at lap 7,
  status 7). Positions in the final frames were unique 1–19.
- `car_frame` already stores per frame: `position`, `current_lap_num`,
  `last_lap_time_ms`, `sector1_time_ms`, `sector2_time_ms`,
  `current_lap_invalid`, `grid_position`, `num_pit_stops`,
  `penalties_seconds`, `result_status` (raw code — see CLAUDE.md, enum codes
  on `car_frame`).
- `telemetry.tyre_stints` (from every Session History packet) stores compound
  **names**; `race_classification` stores tyre stints as **SMALLINT codes**.

## Change 1 — lap rows from Lap Data at the moment of completion

Listener, `dispatcher.py` `_check_lap_completions` (and its state
`_last_lap_nums`).

1. Track per `(session_uid, user_id)`: last seen `last_lap_time_ms`, laps
   completed so far, and the previous frame's `sector1_time_ms`,
   `sector2_time_ms` and `current_lap_invalid` (sector values are split
   minutes/ms in the packet — reuse `_split_time_ms` from `services/car_frame.py`).
2. A lap is completed when `last_lap_time_ms` changes to a new non-zero value
   (keep the existing `current_lap_num` increment as a second trigger, and make
   sure one crossing fires once). Completed lap number = laps-completed counter
   + 1. Seed the counter from `current_lap_num - 1` the first time a car is seen
   so a listener restart mid-race doesn't renumber laps.
3. On completion, upsert a `telemetry.laps` row: `lap_time_ms` =
   `last_lap_time_ms`; sectors 1/2 from the previous frame; sector 3 = lap −
   s1 − s2 (NULL if either is missing or the result is ≤ 0); `is_valid` = not
   the previous frame's `current_lap_invalid`; sector valid flags = `is_valid`
   (Lap Data has no per-sector flags).
4. The Session History row is authoritative and must win:
   `LapsRepository.upsert_laps_batch` currently overwrites on conflict, which is
   right for Session History writing *after* us. Add a separate
   insert-if-absent method (`ON CONFLICT DO NOTHING`) for the Lap Data path so
   a late Lap Data write never clobbers a Session History row.
5. Keep the existing car-setup / tyre-set `on_lap_complete` notifications on
   the same trigger, so they also fire for the final lap.
6. Respect existing gating: race-start gating (`race_started`), the garage skip,
   flashbacks (`_handle_flashback` deletes frame rows above the rewind point —
   reset the per-car completion state for that session the same way
   `_last_session_times` is reset), and `SEND` (frame packets are dropped after
   it, so completions after `SEND` can't be seen — see Change 2's backfill from
   stored frames).

## Change 2 — derived race classification when the game sends none

Listener. Write `race_classification` rows from stored data when a race ends
without a Final Classification.

**Trigger.**
- On `SEND` for a session whose type is in `RACE_SESSION_TYPES`, remember
  `(session_uid, wall-clock time)`.
- About 60 s later, if `FinalClassificationService` hasn't processed that
  session (`_processed_sessions`), derive. The game sends nothing after `SEND`
  in the failure case, so this can't depend on packet arrival:
  `server.py`'s worker thread should use `queue.get(timeout=1.0)` and call a new
  `dispatcher.on_idle()` on timeout (also call it from `handle_packet`), which
  checks the pending deadlines under the dispatcher lock.
- Restart safety: on listener start, run the derivation for any race session
  with a `SEND` row in `events_race_control` older than 60 s and no
  `race_classification` rows. This is also how tonight's race gets backfilled.

**Derivation** (one repository method, SQL over stored data, bounded by
`timestamp >= sessions.session_start_utc` on hypertables — see CLAUDE.md):
- Last `car_frame` row per `entries` user (DISTINCT ON user ORDER BY
  `overall_frame_identifier` DESC) → `result_status`, `position`,
  `grid_position`, `num_pit_stops`, `penalties_seconds`.
- `num_laps` = count of `laps` rows for the car, after a **frame backfill**:
  before deriving, insert missing lap rows from stored frames wherever
  `last_lap_time_ms` changes between consecutive frames (same rules as Change 1,
  insert-if-absent). This recovers laps lost before `SEND` (fox's lap 57
  tonight) without relying on in-memory state.
- `best_lap_time_ms` = min valid `laps.lap_time_ms`.
- `total_race_time` = sum of the car's lap times in seconds when it has a row
  for every lap 1..num_laps, else NULL (needs NOT NULL dropped — see decision).
- `num_penalties` = count of `events_penalties` rows for the car whose
  `penalty_type` is not `WARNING` (tonight: TIME_PENALTY, STOP_GO; confirm the
  game's own count semantics against a real classification before relying on
  it); `penalties_time` = last frame `penalties_seconds`.
- Tyre stints from `tyre_stints` ordered by `stint_number`, compound names
  mapped back to codes with the listener's tyre compound enums (parse
  `UNKNOWN_<n>` back to `n`); `num_tyre_stints` = their count.
- `result_status` stored as the enum **name** (`safe_enum_name`), like the game
  path. `result_reason` = the car's latest `events_retirements.reason` only if
  its final status is not active/finished (this ignores tonight's six spurious
  formation-lap rows for cars that finished), else NULL.
- `position`: order cars by (finished/active first, then `num_laps` DESC, then
  last-frame `position`), and number 1..N so retired cars never collide with
  classified ones.
- `game_points` NULL.

**Write.** Derived rows are inserted `ON CONFLICT DO NOTHING`. The game path
(`insert_race_classification_batch`) keeps `ON CONFLICT DO UPDATE` and must set
the source marker back to `game`, so a real classification that arrives late
replaces a derived one.

## Decision needed before starting (ask the user)

Marking derived rows needs a schema change to `race_classification`: a
`source` column (`'game' | 'derived'`, NOT NULL DEFAULT `'game'`), and
`total_race_time` relaxed to nullable. The repo rule was "no database deployed —
edit `CREATE TABLE` in place and recreate". The live database now holds the
2026-12-06 Q2/Q3/race data. Options:

- **(a)** Edit the `.sql` in place as the definition *and* apply a one-off
  `ALTER TABLE` by hand to the live database (no migration framework). Keeps
  tonight's data, which then gets its derived classification backfilled.
- **(b)** Treat tonight as disposable: recreate the database as before.

Whichever is chosen, update the "no migration path" paragraph in CLAUDE.md
(Schema section) to match.

## Related open item (same race, user's call)

Six `events_retirements` rows in session `2354821868114946704` are spurious
formation-lap BLACK_FLAGGED records (five cars that finished, plus Sir_Ibbo's
before his real exit). The RTMT fix in `f46c1bd` prevents new ones; whether to
delete these is the user's decision. The derivation above ignores them either
way.

## Tests

Listener suite needs Postgres (see CLAUDE.md). **Don't run it against the live
`f1_app` database** — create a scratch one (`create database f1_test`, enable
`timescaledb`, run `schema/run_schema.py` with `POSTGRES_DB=f1_test`, run
`pytest` with `POSTGRES_PORT=7005 POSTGRES_DB=f1_test`, drop it afterwards).
Expect 0 skipped.

- Lap completion: winner's final lap at the flag (no `current_lap_num`
  increment) is written; lapped car taking the flag is not double-counted; a
  Session History row is not overwritten by a later Lap Data completion; a
  restart mid-race seeds the counter without renumbering.
- Derived classification: race scenario (`tests/scenario.py`) variant where the
  player retires and no Final Classification is ever sent → derived rows exist
  after the idle deadline, with correct order, laps, status/reason and tyre
  stints; a real classification arriving afterwards replaces them (`source`
  back to `game`); a race that does get its classification never gets derived
  rows.
- Frame backfill recovers a lap present only in `car_frame`.
- Startup pass derives for an already-ended race with no classification.

## Ship

Commit, push to `master` (GHCR rebuilds the listener image), then — only when
no session is running — `docker compose pull listener && docker compose up -d
listener`. Verify the startup pass backfilled `2354821868114946704`:
19 `race_classification` rows, `source = 'derived'`, fox20072203 with 57 laps.
Update CLAUDE.md's listener section (lap completion trigger, derived
classification, source column).
