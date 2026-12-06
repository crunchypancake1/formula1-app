# Capture fixes plan — 2026-12-06

Source: audit of the 20 sessions captured 2026-08-23 → 2026-11-01 plus the
listener log. The database is recreated from scratch afterwards, so every schema
change is an in-place edit to `schema/**/*.sql` (no migrations).

## Listener

1. **Re-anchor on the post-formation `m_sessionTime` reset.** The game runs the
   formation lap under the race's session UID with `m_sessionTime` 0→~150 s,
   then resets it to 0 at the grid. The dispatcher watches every packet header's
   `session_time`; a drop to under 5 s from more than 1 s higher (not caused by a
   flashback) moves `sessions.session_start_utc` to `now - session_time`, in
   memory and in the database. Formation-phase rows then sit before the anchor
   and fall outside every `timestamp >= session_start_utc` read; race rows get
   wall-clock-correct timestamps, so the Workers' 60 s liveness check and the
   `NOW() - 2 minutes` leaderboard bound work in races.
2. **Gate Motion Ex on race start** like `car_frame`.
3. **Drop frame packets after `SEND`** (0, 2, 6, 7, 10, 13, 16). Classification,
   session history and events still flow.
4. **Refresh `sessions` when its static config changes** instead of writing the
   first packet only; log the changed fields. `time_of_day` is excluded from
   change detection (it ticks during the session).
5. **Lap completion ignores `driver_status`** except "in garage": remote cars
   report "in lap" most of a race, which dropped ~2/3 of their tyre-set
   snapshots.
6. **RTMT confirmation.** Hold each RTMT as pending; write it once that car's
   Lap Data `result_status` leaves active/finished, discard it if the car is
   still active/finished 5 s later. Pending ones are dropped on `SEND`.
7. **Tyre stints from every Session History packet**, de-duplicated per driver,
   so abandoned sessions keep them. Remove the classification gate.
8. **Anonymous drivers.** For a generic name, after the same-weekend
   team+number lookup, reuse the single user whose past entries match
   nationality + race number + platform (ignoring unknown nationality and users
   already in this session); only otherwise mint a new `Player N`.
9. **Lobby snapshots belong to sessions.** Cache the latest Lobby Info and write
   it under the next session that starts (FK to `sessions`), then clear it.
10. **Record `OVEN`/`OVDI`/`PMEN`/`PMDI`** in `events_race_control` (no payload).
11. **No default `timestamp` index on the hypertables** (`create_default_indexes
    => FALSE`): every PK already leads with `timestamp`.

## Workers

12. **Provisional results** (`bot`): when a session has no final classification,
    the finalized card and `/results` fall back to each driver's last frame
    (position, status, gap), laps and best lap, marked *Provisional*.
13. **Feed** (`web`): overtake mode enabled/disabled; a retirement whose reason
    is `FINISHED` before the race is over reads "left the session".

## Docs

14. CLAUDE.md / DEPLOYMENT.md: anchor moves once at the post-formation reset;
    RTMT confirmation; provisional results; lobby attachment.

## Ship

15. Tests (listener pytest, `npm test --workspaces`, typecheck, pyright).
16. Commit + push to `master` → Workers Builds deploys `web`/`bot`; GHCR
    rebuilds the listener image.
17. Back up the old `postgres_data` volume to a tarball, `docker compose down
    -v`, `pull`, `up -d`; verify schema applied, listener healthy, Worker
    health endpoints green.

Not fixable from here: `net.core.rmem_max` needs sudo on the host (command in
DEPLOYMENT.md).
