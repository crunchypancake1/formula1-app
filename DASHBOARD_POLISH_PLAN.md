# Dashboard polish plan

Six issues from the first round of live testing, in implementation order.
Driver↔viewer matching is deliberately out of scope.

Order rationale: the pure, well-tested transforms (3, 4) land first and carry
their own unit tests; the poll/render rework (1, 2) is the risky part and goes
next; the responsive pass (5) is last so it lays out final markup rather than
markup that is about to change.

---

## 1. Feed icons and message cleanup

`web/worker/queries/feed.ts`, `web/worker/dashboard.ts`,
`web/test/queries/feed.test.ts`.

Today `penaltyMessage` produces
`This Lap Invalidated Without Reason — Player 1 (Corner Cutting Gained Time)`:
the penalty type is spelled out in prose, and every feed row gets the same
coloured dot regardless of what happened.

**Message.** The penalty type stops appearing in the text and becomes the icon.
The message carries the driver plus the infringement, with only the qualifiers
the infringement itself does not encode:

| Row | Icon | Message |
|---|---|---|
| `THIS_LAP_INVALIDATED_WITHOUT_REASON` + `CORNER_CUTTING_GAINED_TIME` | `lap-invalid` | `Player 1 — Corner cutting, gained time` |
| `TIME_PENALTY` + `IGNORING_BLUE_FLAGS`, 5s | `time-penalty` | `Player 1 — 5s · Ignored blue flags` |
| `WARNING` + `TRACK_LIMITS`, other driver set | `warning` | `Player 1 — … · with Bards19` |

`time_seconds` stays because no infringement value implies it. `lap_num` and
`places_gained` are selected today and never used — drop them from the SELECT
unless the row text ends up using them.

**Infringement labels.** `displayEnum` yields Title Case
(`Corner Cutting Gained Time`), which reads like an enum. Add
`INFRINGEMENT_LABEL: Record<string, string>` covering all 55 members of
`listener/enums/infringement_type.py` with sentence-case prose
(`Corner cutting, gained time`, `Ignored blue flags`, `Speeding in the pit
lane`). Fall back to `displayEnum` for anything unmapped, so a game patch adding
a member degrades rather than blanking the message — same principle as
`safe_enum_name`.

**Icons.** Add `icon: FeedIcon` to `FeedItem` alongside the existing `kind`
(`kind` drives colour and is asserted by the current tests; leave it). The icon
set is small and symbolic, not one per event:

`flag-chequered · flag-red · flag-yellow · lights · drs · safety-car ·
lap-invalid · time-penalty · drive-through · stop-go · warning ·
disqualified · grid-penalty · retirement · fastest-lap`

`penaltyIcon(penalty_type)` folds the 18 `PenaltyType` members onto it:

- `THIS_LAP_INVALIDATED`, `THIS_AND_NEXT_*`, `THIS_AND_PREVIOUS_*`, and both
  `*_WITHOUT_REASON` variants (10–15) → `lap-invalid`
- `TIME_PENALTY` (4) → `time-penalty`
- `DRIVE_THROUGH` (0), `PENALTY_REMINDER` (3) → `drive-through`
- `STOP_GO` (1), `PARKED_TOO_LONG_TIMER` (8) → `stop-go`
- `WARNING` (5), `TYRE_REGULATIONS` (9) → `warning`
- `DISQUALIFIED` (6), `BLACK_FLAG_TIMER` (17) → `disqualified`
- `GRID_PENALTY` (2), `REMOVED_FROM_FORMATION_LAP` (7) → `grid-penalty`
- `RETIRED` (16) → `retirement`

Race control maps too: `CHQF` → `flag-chequered`, `RDFL` → `flag-red`,
`SCAR` → `safety-car`, `STLG` → `lights`, `DRSE`/`DRSD` → `drs`.

Render as inline `<svg>` from an `ICONS` map in `dashboard.ts` — no extra
requests, and `currentColor` lets the existing `.feed-dot` colour classes
become the icon colour. `.feed-list li` moves to `align-items: flex-start` so
the icon sits on the first text line when the message wraps.

Tests: one case per icon group, one for an unmapped infringement code hitting
the `displayEnum` fallback, one asserting the penalty type no longer appears in
message text.

---

## 2. Race numbers on track-map dots

`web/worker/dashboard.ts`.

`renderDots` writes `d.position` into each dot; it should write
`d.race_number`, which `liveDrivers` already returns.

- `.car-dot` grows 15px → 18px, font 8px → 9px, so two digits fit (numbers run
  to 99).
- Text contrast is currently hardcoded `#0a0a0d`, which is unreadable on the
  darker team colours and fine on the light ones. Derive it from the team
  colour's luminance instead of assuming dark.
- `title` keeps name + position, so position is still one hover away.
- The dot's identity is `data-user-id`, unchanged.

Depends on the driver-meta map introduced in §3 — the fast position poll does
not carry `race_number`.

---

## 3. Track map smoothing

`web/worker/queries/positions.ts` (new), `web/worker/index.ts`,
`web/worker/queries/live.ts`, `web/worker/dashboard.ts`,
`packages/db/src/schema.ts`, `web/test/queries/positions.test.ts` (new).

The stutter has two causes stacked. `POLL_MS` is 3000 but `.car-dot` transitions
over `0.9s linear`, so each dot animates for 0.9s and then sits frozen for 2.1s.
And the transition interpolates a straight chord between two points on a curved
track, so even the moving 0.9s cuts corners.

**Fast position endpoint.** `GET /api/positions` returns only what movement
needs — `user_id`, `lap_distance`, `speed`, `position`, `current_lap_num`,
`pit_status`, `result_status` — with no joins to `users`/`teams`/`entries`, no
timeline read, and no viewer resolution. The client already holds that context
from `/api/live`. It returns the session uid so the client can detect a session
change and force a full resync.

Bound the hypertable scan: `AND timestamp >= NOW() - INTERVAL '2 minutes'`.
CLAUDE.md requires every `car_frame` query to bound `timestamp`, and
`liveDrivers` currently does not — it names only `session_uid`, so it opens
every chunk in the table on every poll. Fix `liveDrivers` the same way while
here; at 1s polling the omission stops being cheap. (Measured locally: the
`DISTINCT ON` itself is ~18ms over 5.9M rows, so the round trip dominates.)

**Cadence.** `/api/live` stays at 3s for leaderboard, feed, timeline.
`/api/positions` polls at 1s on its own chained-`setTimeout` loop, skipping a
tick if a request is still in flight so slow responses cannot stack.

**Motion model.** Per driver: `{ dist, speedMps, sampleAt, renderedDist }`.
On each animation frame, `target = dist + speedMps × elapsed`, and
`renderedDist` eases toward `target` over ~250ms rather than snapping — so a
correction arriving from the server is absorbed instead of seen. Guards:

- No speed, or speed 0 → do not extrapolate, ease to the sampled distance.
- Sample older than ~2.5× the poll interval → freeze, so a dropped connection
  cannot fling cars around the track.
- Backwards jump beyond ~200m (flashback) → snap, do not ease.
- Retired / `IN_PIT_AREA` → freeze; pit-lane distance does not lie on the
  racing line the SVG traces.
- Lap wrap: `lap_distance` resets at the line, so easing must run on the
  shortest signed delta modulo track length, not on raw values.

**Rendering.** `.car-dot` moves from `left`/`top` with a CSS transition to
`transform: translate3d(...)` with no transition — the animation frame owns
position, which removes both the freeze artifact and per-frame layout.

`pointAtFraction` calls `getPointAtLength` on an SVG path; at 22 cars × 60fps
that is ~1300 layout-forcing geometry calls a second. Precompute a lookup table
per zone at map load (sample every ~2 SVG units into a `Float32Array`) and lerp
between entries. The existing `zoneSpan`/`zoneOffset` start/finish-straddle
handling is unchanged — it stays the source of truth for which zone a fraction
falls in.

Cache the viewBox→pixel scale and recompute only on `resize`/`orientationchange`
instead of per render. Pause the frame loop on `document.hidden` and resync on
`visibilitychange` — this matters on phones.

**Driver meta.** The fast payload has no names, teams, or race numbers, so the
client keeps `driverMeta: user_id → { race_number, team_name, driver_name }`
built from `/api/live`. A car appearing in positions before it appears in meta
is skipped until the next full poll.

---

## 4. Continuous countdown

`web/worker/dashboard.ts`, `web/worker/personalView.ts`.

`session_time_left` is painted once per poll and then sits still. Anchor it and
tick locally.

- Store `{ valueSec, atMs, paused }` on each `/api/live` response.
- A 250ms interval writes `#clock` from `valueSec − elapsed`, clamped at 0.
- **Do not tick while `timeline.game_paused` is true.** The column exists on
  `session_timeline` and `latestTimeline`'s `SELECT *` already returns it; a
  paused single-player session would otherwise drift.
- The server is authoritative — a new sample just resets the anchor, including
  when it moves the clock backwards.
- Stop ticking when the session is no longer live.

One ordering detail: `render()` rewrites `#header` wholesale each poll, which
destroys the ticking node. Have the ticker re-resolve `#clock` by id each tick
rather than caching the element — cheap, and avoids restructuring `render`.

`/me` has the identical static clock in `renderIdentity` and gets the same
treatment. The lap counter is not interpolatable and stays as-is.

---

## 5. Mobile layout and team logos

`web/public/images/team-logos/` (new), `web/worker/dashboard.ts`,
`web/worker/personalView.ts`.

### Assets

`web/public/` today holds the 24 track layouts and **nothing else** — no team
logos, no favicon. Full inventory of what the old project
(`~/projects/.f1-24-telemetry/code/web/public/`) has that this one does not,
with a decision on each:

| Asset | Old project | Decision |
|---|---|---|
| Team logo icons | 12 square marks, incl. Audi + Cadillac | **Take.** Core of this item. |
| `favicon.svg` | 1 file | **Take.** `/favicon.ico` 404s on every page load today. |
| `logo.png` | 32 KB | **Take.** Header mark, and an apple-touch icon. |
| Team logo banners | 10 wide lockups | **Skip for now.** No Audi or Cadillac, so it cannot cover the 2026 grid. Revisit if a use case appears. |
| Car side views | 10 `.avif`, 148 KB total | **Optional, `/me` only.** Same gap — no Audi or Cadillac. Needs a fallback before it can ship. |
| Track banners | `shanghai.png` only, 2.5 MB | **Skip.** 1 of 24 tracks, and oversized. |

**Team logos.** Source the 2026 set from
`~/projects/.f1-24-telemetry/docs/F1/2026TeamLogos/SVG/` — all 11 of the current
grid including Audi and Cadillac, which the old project's own `icons/` folder
only has as SVG. Those SVGs are base64-wrapped rasters (5–378 KB each), so
shipping them as SVG buys nothing. A one-off script extracts the embedded PNG,
trims, and downscales to 96px on the long edge (~3–8 KB, alpha preserved).
ImageMagick and PIL are both available locally.

Filename → slug needs care: `RACING BULLS.svg` → `rb`, `RED BULL.svg` →
`red-bull-racing`. Include `sauber` from the old project's icon set too — the
enum member still exists for pre-2026 cars.

Add `teamSlug(teamName)` mirroring `teamColor`'s `_\d+$` strip, since team names
arrive as `MERCEDES_26`. Render with `loading="lazy"`, a fixed box, and an
`onerror` that hides the image — an unknown team degrades to the colour bar
alone rather than a broken icon.

Where the logos go: leaderboard rows (replacing nothing — alongside the existing
colour bar, which stays as the fallback), the `/me` identity block, and the
narrow-viewport row layout below, where the logo does the work the team name no
longer has room for.

**Favicon and logo.** Copy `favicon.svg` and `logo.png` into `web/public/`, and
link the favicon plus an `apple-touch-icon` from both `dashboard.ts` and
`personalView.ts` heads. Both currently emit neither.

### Layout

The grid single-columns at 980px, but nothing below that is tuned for a phone —
the leaderboard is a 7-column table that simply overflows.

- Add a 640px breakpoint. Hide the Int and Last Lap columns there via
  `display: none` on the matching `th`/`td` — CSS-driven, so there is one
  render path rather than two.
- On phones each row reads: position · team logo · 3-letter code · gap · tyre.
  `driverCode()` already exists in `dashboard.ts` and is currently **unused** —
  wire it up for the narrow layout.
- Wrap the table in `overflow-x: auto` as a backstop.
- Header: stack identity and stats below 600px, shrink `.session-type`.
- Track map: cut panel padding on phones so the map goes closer to edge-to-edge.
- Feed: let messages wrap against the fixed-width timestamp.
- Tap targets to ≥44px, `.your-race-link` included.
- `/me`: drop the tyre table's Delta column below 480px. `.identity` and
  `.wear-grid` already behave.
- Add `<meta name="theme-color" content="#0a0a0d">` so the address bar matches.

---

## Verification

One pass at the end, not per item:

```
npm test --workspaces
npm run typecheck --workspaces
```

Then a live session against the local stack (`docker compose up -d`) checking
the map at 1s cadence, the clock ticking through a pause, and the leaderboard on
a real phone viewport.
