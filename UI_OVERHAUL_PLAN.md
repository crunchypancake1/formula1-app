# Web UI overhaul plan

Fixes for the issues from the 2026-12-06 Abu Dhabi live test, plus a general
pass to make `web` look and behave like a timing app rather than a debug page.
Fully decided (see [Decisions](#6-decisions)) — execute the phases in order
without re-asking.

Evidence: the eight phone screenshots from the test (20:28–21:20, Q2/Q3 and the
race), a desktop render of the current `dashboard.ts` against mock data, and a
read of `web/worker/*`. The local database had already been recreated, so
nothing below was checked against that night's rows; items that need real data
are collected under [Verification run](#verification-run).

---

## 1. What is actually wrong (root causes)

| # | Symptom (from the test) | Cause |
|---|---|---|
| A | Leaderboard shows no driver names on mobile | `dashboard.ts` hides `.driver-name` and shows `.driver-code` inside `@media (max-width: 640px)`, but the base `.driver-code { display: none }` rule comes *later* in the stylesheet with equal specificity, so it wins. Phones get neither. |
| B | Drivers vanish from the board (Q2/Q3 showed 6–7 of 10–16; race rows thin out) | `listener/services/car_frame.py` writes no frame for a car whose `driver_status` is 0 (garage), and `liveDrivers` only looks at frames from the last 2 minutes. A car in the garage, or retired, drops off 2 minutes later. |
| C | Two drivers at P5 (20:52) | Same cause: a car that just went to the garage keeps its last frame's `position` for 2 minutes while the live cars have moved on. |
| D | Gap is "—" for most rows in qualifying | The board shows race gaps (`gap_to_leader_ms`), which mean nothing in qualifying. Qualifying needs best lap and gap to the fastest lap. |
| E | Header says `1 / 1 LAP` in qualifying; race shows a 2-hour "remaining" clock | The header shows the same two stats in every session type. |
| F | Overtake badge on every car in qualifying | Rendered whenever `overtake_active`; the session type is never checked. |
| G | `/me` frozen after retirement | `personalFrame` returns the car's latest frame, which stops at the retirement. Nothing reads `events_retirements` or `result_status`. Ahead/behind rows are joined on `position ± 1` over frames that include stale ones, so they freeze too. |
| H | "Life left" on `/me` is wrong | It prints `usable_life − wear`, subtracting a wear percentage from a lap count. `life_span` is already "laps left" (packet reference, Tyre Sets). |
| I | Yellow flags not on the map | The map never reads `marshal_zone_flags`; it only feeds a status pill. The SVGs already carry `data-zone` per marshal zone, so highlighting them is straightforward. Whether the game fills `m_zoneFlag` in online lobbies still has to be confirmed (see the verification run). |
| J | Race Director is a narrow column under the map on desktop; the map panel has a large empty area | `.feed { grid-column: 1 / -1 }` sits on the inner `.panel`, not on the `#feed` grid item, so it never spans. The map panel stretches to the 22-row leaderboard's height. |
| K | Mobile rows are ~90 px tall; the board takes four screens | Tyre age wraps under the tyre icon, and badges stack on top of each other. |
| L | Race Director scrolls inside the page on mobile | `max-height: 360px; overflow-y: auto` creates a nested scroll area, which is awkward on touch. |
| M | Feed order glitch: "Session ended 14:59" listed *below* a 12:29 event (21:00 shot) | Sorted by `overall_frame_identifier`; the SEND row apparently carries a lower frame id. Needs a data check. |

---

## 2. Who uses this, and what they need

The screenshots are all from a phone, opened from a Discord link. Design mobile
first; desktop is the wide variant.

1. **Spectator in Discord** (a league member not driving, or one who has been
   knocked out or retired). *"Show me who's leading, the gaps, who's pitted or
   out, and what just happened."* → Readable names at a glance, interval/leader
   toggle, retirements kept on the board, a race-control feed that reads like
   the TV one.
2. **Driver who just retired or was eliminated.** *"I'm out. Where did I end
   up, and how is the race going?"* → `/me` switches to a "you're out" state
   with their result, and points back at the live race instead of freezing.
3. **Driver checking `/me` on a second screen** (pit-stop planning in a long
   race). *"Who's around me, what are they on, and what tyres do I have
   left?"* → A compact battle panel and grouped tyre sets with correct laps
   left.
4. **League steward / host.** *"Who got warnings and penalties, and for
   what?"* → Stewarding events grouped by driver and filterable, warning and
   penalty counts on the board.
5. **Anyone during qualifying.** *"Who's on a lap, who's in the drop zone,
   what's the time to beat?"* → A qualifying board ordered by best lap, gap to
   P1, status (out lap, push lap, pit), the cutoff line.
6. **Anyone after the flag.** *"What was the result?"* → After `SEND` the page
   shows *Finished*, with the classification (or a provisional one), not a
   frozen "LIVE" board.

---

## 3. Design principles (from research)

- **The timing tower is the product.** The official F1 Live Timing puts every
  driver's gap, lap time and tyre on one screen and changes columns with
  rotating headers instead of new screens. F1 Replay Timing switches gap/interval
  by tapping a header; Formula-Timer cycles the comparison target by clicking
  the column header. → One gap column with a header toggle, remembered across
  visits.
- **Hierarchy, not decoration.** Position, name and gap are primary. Team,
  tyre and status are secondary. Race number and tyre age are tertiary and go
  behind a tip, as you asked. Status chips are allowed only where they change
  what a viewer understands (PIT, OUT, DNF, +5s).
- **Tooltips don't work on touch.** NN/g: hover tooltips fail on touchscreens;
  use a *popup tip* (tap to open, tap elsewhere to close), support keyboard
  focus, and never put information the task depends on only behind a tip.
  Tyre age and race number are optional detail, so they qualify. Compound
  stays visible.
- **Use the sport's own symbols.** FIA race-control messages are "BLACK AND
  WHITE FLAG FOR CAR 30 (LAW) - TRACK LIMITS", "5 SECOND TIME PENALTY FOR CAR
  10…", "LAP DELETED". Formula-Timer and f1-pitwall use real flag icons plus a
  short label (B&W, DEL). → Real flag glyphs plus a text chip, no invented
  warning triangles.
- **Map shows flags per marshal sector.** Open-source dashboards
  (BENNNZO/f1-dashboard) turn each marshal sector yellow or red when a flag is
  out there, and show a track-status bar (green, yellow, SC, VSC, red). The
  game gives us exactly that data.
- **Retired and pit cars are dimmed, not removed** (TV graphics and the
  dashboards above).
- **Don't lie about liveness.** F1 Vision drops the pulsing LIVE badge once a
  session is over and shows plain results.
- **Touch targets ≥ 44 px, tabular numbers everywhere, no nested scroll areas.**

---

## 4. Plan

Phases are ordered so data correctness lands before restyling: a nicer
leaderboard that still drops drivers is not an improvement.

### Phase 0 — Foundations (makes the rest cheap)

`dashboard.ts` and `personalView.ts` are each one template string of CSS and
one of ES5 JavaScript. Team colours, tyre helpers, `escapeHtml`,
`formatClock` and the panel styles are copy-pasted between them, and none of
the client logic can be unit-tested.

- Move the client into TypeScript modules under `web/client/`
  (`shared/format.ts`, `shared/teams.ts`, `shared/tyres.ts`, `shared/tip.ts`,
  `dashboard/*.ts`, `me/*.ts`) and one shared `web/client/styles.css` built on
  design tokens.
- Bundle with esbuild through Wrangler's `build.command` (it runs on both
  `wrangler dev` and `wrangler deploy`, so Workers Builds still deploys on push
  with no dashboard change) into `public/build/`. `renderDashboard()` and
  `renderPersonalView()` become small HTML shells that reference those assets.
  `public/build/` is gitignored.
- No framework: a small keyed-row updater (rows keyed by `user_id`) is enough,
  and it also enables row-slide animation (FLIP) when positions change.
- Pure client logic (gap formatting, lapped detection, tyre grouping, session
  rules) gets vitest coverage the way `web/test/queries/*` already does.
- Design tokens: one type scale (12/13/15/18/24/32), spacing in 4 px steps,
  one radius, panel colours, a semantic palette (track status, tyre compounds,
  purple/green timing colours), and each team's colour plus a *text-safe*
  variant: dark team colours such as Audi `#bb0a30` or Red Bull `#3671c6` are
  lightened until they reach 4.5:1 contrast on the panel background. That is
  needed for coloured driver names in the feed.
- Fonts: keep the native system stack, which is SF Pro on the iPhone these
  screenshots came from, with `font-variant-numeric: tabular-nums` on every
  number. Drop the `"Inter"` entry: it is declared but never loaded.

### Phase 1 — Data correctness

**1.1 Build the leaderboard from the roster, not the last 2 minutes.**
`liveDrivers` becomes: `telemetry.entries` for the session, `LEFT JOIN LATERAL`
the car's latest `car_frame` (`ORDER BY overall_frame_identifier DESC LIMIT 1`,
bounded by `timestamp >= sessions.session_start_utc`, using
`idx_car_frame_session_driver_frame`), plus best lap, confirmed retirement
(`events_retirements`), and a `stale` flag: the car's latest frame is more than
~10 s behind the session's newest frame. Compare against the newest frame, not
`NOW()`, because frame timestamps are derived from the session anchor.
`/api/positions` gets the same bound and keeps its minimal payload.

**1.2 Ordering rules per session type** (pure function, tested):
- *Race / sprint*: live cars in game `position` order; stale cars and retired
  cars (`result_status` ∈ RETIRED/DNF/DSQ/NOT_CLASSIFIED, or a confirmed RTMT)
  go below them, dimmed, in last-known order. This also removes the duplicate
  positions.
- *Qualifying / practice*: order by best lap, cars with no time at the bottom.
  Stale cars are shown as **PIT** (in the garage) rather than removed.
- *Q2/Q3/SQ2/SQ3*: eliminated drivers must not show. Prefer whatever the game
  marks them with (`result_status` INACTIVE, or no frame at all). Fall back to
  the previous qualifying session with the same `weekend_link`'s classification
  if the game marks nothing. Decided by the verification run.

**1.3 Lapped cars**: when a car is ≥ 1 lap down on the leader (from
`total_distance` / track length), the gap column shows `+1 LAP`, not seconds.

**1.4 Feed returns structured items**, not a pre-joined sentence. See Phase 3.

**1.5 `/me` state**: `/api/me` returns `state`: `waiting` | `racing` | `pit`
| `retired` | `finished` | `ended`, plus the retirement lap and reason when
known. Ahead/behind come from the same ordered board as 1.2 (live cars only),
not from `position ± 1` over stale frames.

**1.6 Tyre life**: "laps left" is `life_span`.

**1.7 Session ended**: `/api/live` reports `ended: true` once a `SEND` race-control
event exists for the session. The response then carries the classification:
`race_classification` / `qualifying_classification` when present, otherwise the
provisional last-frame result. Lift `provisionalResults` from
`bot/src/queries/results.ts` into `@f1/db` so both Workers share it.

### Phase 2 — Leaderboard

Mobile row (~40 px, one line):

```
 3 ▌ [logo] Gordini51…        +0.412   (M)   +5s
```

- **Names always visible**, which fixes A. Full gamer tag, ellipsis-truncated
  to the space available; no 3-letter codes (gamer tags don't abbreviate
  well: "FURIOS_Donyy56" → "FUR"). Team logo stays; the colour bar is the
  team marker.
- **Race number and tyre age move to a tip**, as you asked. Tapping (or hovering
  on desktop) the tyre opens *"Medium · 10 laps · 1 stop"*; tapping the driver
  name opens *"#56 · Williams · P3 from P7 on the grid"*. One shared tip
  element, positioned in JS: CSS anchor positioning is only partial before
  iOS Safari 27. It closes on an outside tap, scroll or Escape. Real
  `<button>`s, so it works with the keyboard.
- **Gap column toggle**: the header is a two-state button, `INTERVAL ⇄ LEADER`.
  The choice is saved in `localStorage`, and the default is Interval in races,
  matching TV. Interval under 1.0 s is highlighted. In qualifying the same
  toggle switches between gap to P1's best lap and gap to the car ahead's best
  lap.
- **Session-aware columns**:
  - *Race*: Pos · Driver · Gap/Int · Tyre · Status. Desktop also shows Last lap
    (purple/green colouring kept), Best lap, Pits, and positions gained vs grid.
  - *Qualifying/practice*: Pos · Driver · Best lap · Gap · Tyre · Status (OUT
    LAP / PUSH / IN LAP / PIT from `driver_status`). Desktop adds Last lap and
    sectors. The cutoff line stays.
- **Status column, one chip at most**, by priority: `DNF` › `PIT` › `+5s`
  (unserved time penalties, `penalties_seconds`) › `OVERTAKE` (races only,
  which fixes F) › `OUT LAP` (qualifying/practice only: in online races other
  players' `driver_status` reads "in lap" most of the time, so it is noise
  there).
- **Retired rows** stay on the board, greyed, with `DNF` in the gap column and
  the position shown as `—`. A driver who left the session is shown the same
  way, like a retirement on TV.
- **Your row** is highlighted with a subtle accent outline when the viewer
  resolved to a driver, so "where am I" is instant.
- Position changes animate as a 250 ms row slide (FLIP); disabled under
  `prefers-reduced-motion`.

### Phase 3 — Race Director

**Structured items** from `queries/feed.ts`:

```ts
interface FeedItem {
  frame: number; sessionTime: number; lap: number | null;
  kind: FeedKind; icon: FeedIcon;
  driver: { name: string; team: string } | null;
  headline: string;          // "Corner cutting"
  detail: string | null;     // "ran wide, gained a small amount of time"
  chip: string | null;       // "WARNING" | "LAP DELETED" | "+5s" | "DRIVE-THROUGH" | "DSQ" | "SC" …
}
```

`INFRINGEMENT_LABEL` becomes `{ headline, detail? }` per member:

| Code | Headline | Detail |
|---|---|---|
| `CORNER_CUTTING_RAN_WIDE_GAINED_TIME_MINOR` | Corner cutting | ran wide, gained a small amount of time |
| `CORNER_CUTTING_GAINED_TIME` | Corner cutting | gained time |
| `LAP_INVALIDATED_RUNNING_WIDE` | Lap deleted | running wide |
| `MULTIPLE_WARNINGS` | Multiple warnings | — |
| `IGNORING_BLUE_FLAGS` | Ignored blue flags | — |
| `COLLISION_FAILED_TO_HAND_BACK_POSITION_SINGLE` | Collision | failed to hand back a position |

The penalty type becomes the chip, not part of the text:
`rothNz  Multiple warnings  [+3s]`. The unknown-code fallback to `displayEnum`
stays.

**Rendering**: the driver name in the team's text-safe colour, bold; the
headline in normal weight; the detail on the same line where it fits, in
smaller dimmed text (`--text-dim`, 0.8 em), wrapping underneath otherwise.
Example:

> **Bards19** Corner cutting <small>ran wide, gained a small amount of time</small>

**Icons, using real flag glyphs** (pole plus rectangular flag, drawn as SVG, not
emoji):
- Warnings, lap deletions and time/drive-through/stop-go penalties → **black
  and white diagonal flag**, with the chip saying which (`WARNING`,
  `LAP DELETED`, `+5s`, `DRIVE-THROUGH`, `STOP & GO`). Monochrome by design; the
  chip carries the severity colour (grey warning, amber time penalty, red
  serve-in-pit).
- Disqualification → black flag. Red flag → red flag. Chequered → chequered.
  Yellow (if the game ever emits one as an event) → yellow flag.
- SC / VSC → a yellow "SC" / "VSC" board, as on the TV graphics. Lights out →
  five start lights. Overtake enabled → green `OVERTAKE` chip. Fastest lap →
  purple stopwatch. Retirement → grey `DNF` chip.

**Layout**: no nested scroll. Show the latest 8 with a "Show all (n)" button
that expands in place. Filter chips: `All · Stewarding · Race control`, saved
in `localStorage`. Each row shows `L11` when the lap is known (penalties carry
`lap_num`) and the session clock otherwise. Fix M by sorting on
`(session_time, frame)` within one session.

### Phase 4 — Track map

- **Marshal-zone flags**: after each `/api/live` poll, set
  `path.zone[data-zone=i]` to yellow (with a soft glow) when
  `marshal_zone_flags[i] === 'YELLOW'`. If the verification run shows the
  game leaves `m_zoneFlag` empty online, fall back to cars whose
  `vehicle_fia_flags` is YELLOW and light the zone they are in.
- **Track status**: SC/VSC → whole track amber dashed outline; red flag →
  red; green clears it. This mirrors the status bar in Phase 5.
- **Crop to the circuit**: compute the drawn path's bounding box once and set
  the `viewBox` to it plus padding. Yas Marina currently fills about half of
  its 4:3 box, so the map can get about 40% bigger at the same height on a
  phone.
- **Cars**: retired cars removed; cars in the pit lane at 50% opacity; the
  viewer's own car ringed white and drawn on top; the leader drawn above
  others when they overlap. Tapping a dot opens the same tip as the board
  (name, position, gap).
- Desktop: the map panel sizes to its content, so there is no empty area
  (fixes J).

### Phase 5 — Header, status and page states

- **Track-status bar** under the header, full width: GREEN (thin, quiet) ·
  YELLOW (sector count, "Yellow in sector 7") · SC · VSC · RED (all bold
  colour fills). Weather becomes a small secondary line: icon, track and air
  temperature.
- **Session-aware hero stat**: races show `LAP 11 / 58` big. Qualifying and
  practice show the countdown big, plus the segment ("Q2") with the cutoff
  ("Top 10 advance"); `1/1 LAP` goes away (fixes E). Drop the 2-hour
  race-remaining clock unless the race is time-limited.
- **States**: *Connecting* (skeleton rows rather than a centred word) · *Live*
  · *Finished* (badge changes from pulsing LIVE to a static FINISHED, the board
  becomes the classification with a "Provisional" label when derived, the feed
  stays) · *No session* (what's next, link to Discord).
- Compact sticky header on mobile once scrolled: status colour, lap or clock,
  "Your race →".
- **Layout**: mobile stacks leaderboard → map → feed (the board is what people
  open it for; the map is first today). Desktop is two columns: leaderboard on
  the left; map on top and Race Director below it on the right.

### Phase 6 — `/me`

- **State-driven layout** from 1.5:
  - *Racing*: identity strip (position, gap to car ahead, lap, warnings and
    penalty count), Battle, Tyre sets, Tyres now.
  - *Pit*: same, with a "In the pits" status.
  - *Retired*: banner "You retired on lap 23 — Terminal damage", the
    provisional position, and a prominent "Follow the race →". Battle, tyre
    sets and tyre wear are hidden, because they would show the moment of
    retirement as if it were current (fixes G, and the "Tyres now 0.0%" in the
    21:17 shot).
  - *Finished / ended*: result card (position, grid → finish, best lap, pit
    stops, penalties), from the classification when available.
- **Battle**: rows show name (in team colour), tyre (tip shows age), and the
  gap with a trend arrow (closing/opening over the last few polls, kept on the
  client). Under 1.0 s is highlighted as now.
- **Tyre sets, grouped**: fitted set first and always on its own row, then
  identical unused sets collapsed: same visual compound, wear and life →
  `(W) ×3  new  40 laps`. Used sets stay individual (wear differs anyway).
  Order: fitted, then S/M/H/I/W, then lowest wear first. Laps left from
  `life_span` (fixes H). Compound shown as the same circled icon as the
  leaderboard (today it is a bare coloured letter).
- **Tyres now**: a small 2×2 car diagram with each corner coloured from green
  to red by wear, plus the percentage, instead of four grey boxes.
- The "lap N" in the tyre-set title becomes "updated lap N" and is dimmed
  when more than one lap old.

### Phase 7 — Polish

- Panel headings: sentence case at 13 px semibold, not tracked uppercase on
  every panel; one uppercase style reserved for table headers.
- Remove the panel-within-page padding stack on mobile: panels go edge to edge
  under 480 px with 12 px gutters.
- Empty/error states with a short explanation and a retry, not "Connecting…"
  forever (the current `catch` silently shows "No live session" on a network
  error).
- `prefers-reduced-motion` respected (pulse, row slide, map easing).
- Lighthouse/axe pass for contrast and tap targets on a 390 px viewport.

---

## 5. Verification run

The database was recreated, so the open data questions need one fresh session.
Run an offline weekend against AI (every AI car is a participant, so the
listener records them like players): short Q1–Q3 and a 5-lap race, with one
crash to bring out a yellow, and the player retiring from the pause menu.
Then check:

1. `session_timeline.marshal_zone_flags` contains `YELLOW` during the incident
   → decides between the zone flags and the `vehicle_fia_flags` fallback in
   Phase 4.
2. Q2/Q3: what eliminated cars send (`result_status`, any frames at all) →
   decides the 1.2 filter.
3. A retired car: does `driver_status` go to 0 (so frames stop) and when does
   `result_status` change relative to the RTMT event?
4. The `SEND` row's `overall_frame_identifier` relative to the frames before it
   (M).
5. `car_frame_damage` tyre wear after the player retires ("Tyres now 0.0%").

6. Garaged qualifying cars stop sending `car_frame` rows. The stale → "pit"
   model for qualifying and practice depends on it; a car that keeps sending
   frames in the garage would read as running.
7. Qualifying cutoffs (16 from Q1/SQ1, 10 from Q2/SQ2) are hard-coded for the
   22-car grid; check what a smaller lobby uses.

Repeat 1 in the next online league session, since online behaviour may differ.

Also: vitest for every new pure function (ordering, lapped detection, tyre
grouping, feed items, `/me` state), query tests updated for the new shapes,
`npm test --workspaces` + `npm run typecheck --workspaces`, and screenshots at
390 px and 1440 px for race, qualifying, retired-`/me` and finished states from
a mocked `/api/live`.

---

## 6. Decisions

Settled 2026-12-07; the phases above already assume them.

1. **Client build step** (Phase 0): yes — TypeScript modules under
   `web/client/`, bundled by esbuild through Wrangler's `build.command`, no
   framework.
2. **Mobile order**: stacked leaderboard → map → feed, with a compact sticky
   header. No bottom tabs.
3. **Gap column**: one toggled column (Interval ⇄ Leader) at every width;
   desktop adds Last/Best lap, not a second gap column.
4. **Retired driver position**: `—` with `DNF` in the gap column, row greyed
   and moved below the running cars.
5. **Stewarding icon**: the black-and-white flag for every warning, lap
   deletion and time/drive-through/stop-go penalty; the chip says which.
   Black flag for DSQ.

## Out of scope

Lap charts, sector mini-sectors, team radio, historical session browsing,
the Discord bot's cards, viewer matching.
