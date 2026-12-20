# Responsive, multi-device frontend

Plan for `code/web` (dashboard `/`, personal view `/me`, race reports `/news`). Scope: one
documented, test-enforced strategy for sizing and layout on every screen and input type, applied to
every stylesheet and the few views and components whose markup or behaviour it affects. Out of
scope: a light theme, print styles, right-to-left locales, new features, a UI framework, PostCSS or
any other CSS build step.

## Problem

The component restructure gave every class one owner, but sizing and layout have no strategy:

- **Breakpoints are ad hoc.** Five pixel values (`479px`, `639px`, `640px`, `980px` and the board's
  `640px`) appear in seven files, mixing `min-width` and `max-width`, so styles are partly
  mobile-first and partly desktop-first overrides.
- **Components ask the viewport, not their own space.** The leaderboard switches to its nine-column
  layout at a 640px *viewport*, but from 980px it sits in the `1.5fr` column of a two-column grid. At
  a 980–1100px viewport the panel is about 540–600px wide while its fixed columns need about 35rem
  plus the driver column, so the driver name collapses to nothing. `panel`, `sessionHeader`,
  `trackStatus` and `backLink` also restyle on viewport width while living in containers of
  different widths.
- **Everything is pixels.** Spacing tokens (`--s1`…`--s6`), icon sizes, tap targets, page padding and
  ~60 other declarations are `px`, so a user who raises the browser's default font size gets
  bigger text in unchanged boxes. Font sizes are fixed `rem` steps named after pixel values
  (`--fs-13`), and headings are the same size on a 320px phone and a 2560px monitor.
- **Touch is an afterthought.** `:hover` rules fire and stick on tap. Filter pills, the gap toggle and
  the tyre button are 32–40px tall: they pass WCAG 2.2's 24px minimum but are fiddly with a thumb
  on a rig-side tablet. There is no `:focus-visible` style anywhere, so keyboard focus is invisible
  on dark backgrounds.
- **Device edges are ignored.** The shells set `viewport-fit=cover` but nothing reads
  `env(safe-area-inset-*)`, so content runs under the notch in landscape. `body` and the empty state
  use `100vh`, which on mobile browsers is taller than the visible area.
- **Big screens are wasted.** The dashboard stops at 1400px and stays two-column, although a second
  monitor or TV beside the rig is a natural place for it. `/me` is a 720px single column even on a
  landscape tablet.
- **Small leftovers:** `.board__desktop` needs `!important`; the track map re-measures only on
  `window` resize, not when its column changes size; car dots are centred with a hard-coded
  `HALF_DOT = 9` that breaks if their size changes; the tooltip decides hover support once at
  start-up; the news result table scrolls sideways but cannot be reached by keyboard and loses the
  driver column when scrolled.

## Research summary

Current guidance agrees on a layered approach:

- **Intrinsic first.** Let content and Grid/Flexbox decide (`flex-wrap`, `repeat(auto-fit,
  minmax(min(100%, X), 1fr))`, `minmax(0, 1fr)`) and add a query only where the layout must change
  shape. (Every Layout's composition primitives; Chrome's modern web guidance.)
- **Container queries for components, media queries for the page and for the device.** A component
  adapts to the space its parent gives it (`@container`), so the same component works in a sidebar,
  a column or full width. Viewport media queries are kept for page-level structure and for device
  capabilities and preferences (`hover`, `pointer`, `prefers-reduced-motion`). Size container
  queries are Baseline (2023) with over 90% global support.
- **Mobile-first, one breakpoint scale.** Base styles are the narrow layout; queries only add
  (`width >= X`). Breakpoints are a short, named scale in `rem`/`em` so they follow the user's font
  size. `@custom-media` would let CSS name them, but in December 2026 it is still only behind a flag
  in Firefox, so the scale is enforced by a test instead.
- **Fluid type and space with `clamp()`, zoom-safe.** Interpolate between a minimum and maximum
  viewport (Utopia's method), always as `rem + vi`, never bare `vw`, so browser zoom still scales the
  text; keep each step's maximum under 2.5× its minimum so 200% zoom (WCAG 1.4.4) remains possible.
- **`rem` for type and space, `px` only for hairlines.**
- **Input-aware, not device-sniffing.** Gate hover effects behind `@media (hover: hover)`; enlarge
  dense targets under `@media (any-pointer: coarse)`; meet WCAG 2.2 2.5.8 (24px) everywhere and
  44px for primary actions; always show `:focus-visible`.
- **Device edges:** `env(safe-area-inset-*)` with `viewport-fit=cover`; `dvh`/`svh` instead of `vh`.
- **Dense tables:** keep the grid (stacked cards read badly for comparison data); drop low-priority
  columns in narrow containers, or scroll inside a focusable region with sticky leading columns.
- **Organisation:** cascade layers (`@layer`) make precedence independent of file order and selector
  weight, which removes the need for `!important`. Logical properties (`inline`/`block`) describe
  layout independent of writing direction.

Sources: Chrome's modern web guidance on responsive design and responsive tables
(developer.chrome.com/docs/modern-web-guidance), web.dev "Responsive and fluid typography with
Baseline CSS features", Utopia (utopia.fyi), Every Layout (every-layout.dev), Smashing Magazine
"Addressing Accessibility Concerns With Using Fluid Type" (2023), Adrian Roselli "Responsive Type and
Zoom", W3C "Understanding SC 2.5.8 Target Size (Minimum)", caniuse `@custom-media`.

## The strategy

These rules go into `.claude/rules/web-ui.md` under a new "Responsive" heading and are enforced by
`test/ui/responsive.test.ts` (Phase 5).

1. **Mobile-first.** A stylesheet's unqueried rules are the narrowest layout. Width queries use range
   syntax with `>=` only: `@container panel (width >= 40rem)`, `@media (width >= 60rem)`. No
   `max-width`, no `<`, no `min-width:` form.
2. **One scale.** Every width query uses one of `30rem`, `40rem`, `60rem`, `100rem`. A new value is a
   deliberate change to the scale (the rule doc and the test), not a one-off.

   | Step | Width | Typical meaning |
   | --- | --- | --- |
   | `30rem` | 480px | beyond a phone in portrait: panels get borders and radius, rows un-stack |
   | `40rem` | 640px | a container wide enough for the full leaderboard |
   | `60rem` | 960px | two page columns |
   | `100rem` | 1600px | three page columns (second monitor, TV) |

3. **Who may query what.**
   - `@media` with a width feature appears only in `ui/base.css`, for page structure.
   - Components use `@container` against a **named** container: `page` (the page's content box) or
     `panel` (the panel the component sits in). A component never queries its own element.
   - Whether a page runs edge to edge is a page decision, so `base.css` publishes it to components as
     inherited custom properties set on `.page` (`--edge-radius`, `--edge-radius-sm`, `--edge-border`,
     `--edge-inset`; see Phase 2). Components that change on a full-bleed page read those properties
     and need no query.
   - `container-type`/`container` is declared in exactly three places: `.page` (`ui/base.css`),
     `.news-page__main` (`newsPage.css`), both named `page`, and `.panel` (`panel.css`), named
     `panel`.
   - Any stylesheet may use the capability and preference media features `hover`, `any-hover`,
     `pointer`, `any-pointer` and `prefers-reduced-motion`.
4. **Units.**
   - Font sizes come from the type scale: `font-size: var(--step-n)`, `inherit`, or a relative `em`.
     No literal `px`/`rem` font size outside `tokens.css`.
   - Lengths are `rem`, `em`, `%`, `ch`, `fr`, `vi`/`dvi`, container units or tokens. A literal `px`
     value larger than `2px` (hairline borders and outlines) appears only in `tokens.css`.
   - No `vh`; use `dvh` (fills the visible area) or `svh`.
5. **Fluid where it matters.** Steps 1–4 of the type scale, the page gutter and panel padding are
   `clamp(min, rem + vi, max)` between a 20rem and a 90rem viewport. Small text (steps −4…0) stays
   fixed: data-dense tables must not shrink on phones.
6. **Input.** `:hover` appears only inside `@media (hover: hover)`. Primary actions (buttons, links
   styled as buttons, back link, battle rows) are at least `var(--target)` (2.75rem) tall. Compact
   controls (filter pills, the gap toggle, `.button--small`, news nav links) are at least
   `var(--target-compact)` tall: 2rem, rising to 2.75rem under `any-pointer: coarse`. Controls inside
   a fixed grid track (the tyre button) are at least `var(--target-dense)` (2rem) in both axes, which
   clears WCAG 2.2's 24px with room to spare without overflowing their track. Exempt: map car dots
   (the board carries the same information), inline text links and `.button--plain`. A global
   `:focus-visible` outline is never removed, and focused elements never scroll under the sticky bar.
7. **Logical properties.** No `left`/`right`/`top`/`bottom` sides in property names
   (`margin-left`, `padding-top`, `border-bottom`, `left:` …) and no `text-align: left|right`; use
   `inline`/`block` and `start`/`end`. `width`/`height` stay as they are (common practice; not part of
   the rule). The one exception is `.car-dot`, placed from physical x/y coordinates measured in JS: it
   keeps `inset: 0 auto auto 0` (an `inset` shorthand, which the rule allows).
8. **Layers, no `!important`.** `build.mjs` wraps the bundle in `@layer tokens, base, components,
   views`. Source files declare no `@layer` themselves. `!important` exists only in the
   `prefers-reduced-motion` reset in `base.css`.

## Tokens (`ui/tokens.css`)

Replace the type and space tokens; add layout, target and focus tokens. Use these exact values (min
viewport 20rem, max 90rem; slope = (max − min) / 70rem):

```css
--step--4: 0.625rem;
--step--3: 0.6875rem;
--step--2: 0.75rem;
--step--1: 0.8125rem;
--step-0: 0.9375rem;
--step-1: clamp(1rem, 0.9643rem + 0.1786vi, 1.125rem);
--step-2: clamp(1.25rem, 1.1786rem + 0.3571vi, 1.5rem);
--step-3: clamp(1.5rem, 1.3571rem + 0.7143vi, 2rem);
--step-4: clamp(1.75rem, 1.5357rem + 1.0714vi, 2.5rem);

--s1: 0.25rem;  --s2: 0.5rem;  --s3: 0.75rem;  --s4: 1rem;
--s5: 1.25rem;  --s6: 1.5rem;  --s7: 2rem;     --s8: 3rem;

--gutter: clamp(0.75rem, 0.3929rem + 1.7857vi, 2rem);
--space-panel: clamp(0.75rem, 0.6786rem + 0.3571vi, 1rem);

--page-max: 87.5rem;
--page-max-wide: 120rem;
--personal-max: 45rem;
--personal-max-wide: 72rem;
--measure: 68ch;

--target: 2.75rem;
--target-compact: 2rem;
--target-dense: 2rem;
--sticky-height: 3rem;

--focus: var(--link);
--map-label-size: 12px;
```

Add `@media (any-pointer: coarse) { :root { --target-compact: var(--target); } }` at the end of
the file. `--map-label-size` stays `px` because it sizes SVG text in viewBox units.

Old → new type mapping, applied everywhere: `--fs-12` → `--step--2`, `--fs-13` → `--step--1`,
`--fs-15` → `--step-0`, `--fs-18` → `--step-1`, `--fs-24` → `--step-2`, `--fs-32` → `--step-3`;
literal `0.6875rem` → `--step--3`; `0.62rem` (tyre glyph) and `9px` (car dot) → `--step--4`;
`1.0625rem` (article body) → `--step-1`. The news article headline moves up to `--step-4`. Remove
the `--fs-*` tokens. Steps 1–3 top out at the old sizes, so desktop text is unchanged; they are only
smaller on phones.

Pixel → rem conversion for everything else: divide by 16 and use a space token where one matches
(4/8/12/16/20/24/32/48px → `--s1`…`--s8`); otherwise a literal rem (for example 7px → `0.4375rem`,
56px → `3.5rem`, 18px → `1.125rem`). `1px`/`2px` borders, outlines and radii stay `px`.

## Phases

Each phase is one commit; `npm test --workspaces` and `npm run typecheck --workspaces` pass after
every commit (Phase 5's new test is the only one that fails before Phase 5).

### Phase 1 — Tokens and layers

- `ui/tokens.css`: the token block above; delete `--fs-*`.
- Every stylesheet: rename `--fs-*` to `--step-*` per the mapping (mechanical; no other change in
  this commit).
- `build.mjs`: emit `@layer tokens, base, components, views;` first, then wrap `tokens.css` in
  `@layer tokens { … }`, `base.css` in `@layer base { … }`, every component stylesheet in
  `@layer components { … }` and every `client/**/*.css` in `@layer views { … }`. Keep the current
  file order inside each layer.

### Phase 2 — Page structure (`ui/base.css`, shells, views)

Rewrite `base.css` mobile-first:

- `html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; scroll-padding-block-start:
  calc(var(--sticky-height) + env(safe-area-inset-top)); }`, so keyboard focus and in-page jumps
  never land under the fixed sticky bar (WCAG 2.2 2.4.11).
- `body { min-height: 100dvh; … }` (was `100vh`).
- `:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }`.
- `.page`: `container: page / inline-size; max-inline-size: var(--page-max); margin-inline: auto;`
  padding: block-start `0`, block-end `calc(var(--s7) + 0.5rem + env(safe-area-inset-bottom))` (40px
  today), inline `env(safe-area-inset-left)` / `env(safe-area-inset-right)` (full-bleed on phones).
  It also sets the edge properties for a full-bleed page:
  `--edge-radius: 0; --edge-radius-sm: 0; --edge-border: 0; --edge-inset: var(--s3)`.
- From `@media (width >= 30rem)`: `.page` gets `padding-block: var(--s4) var(--s8)` (plus
  `env(safe-area-inset-bottom)` at the end), inline padding
  `max(var(--gutter), env(safe-area-inset-left))` and the same for right, and
  `--edge-radius: var(--radius); --edge-radius-sm: var(--radius-sm); --edge-border: 1px;
  --edge-inset: 0`. Because gutters and edges switch on the same condition, panels can never be
  square while the page already has gutters.
- `.layout`: one column, `gap: var(--s2)`, `margin-block-start: var(--s2)`; from `30rem` both become
  `var(--s4)`. From `60rem`,
  `grid-template-columns: minmax(0, 1.5fr) minmax(22.5rem, 1fr); align-items: start`. From `100rem`,
  `.page:not(.page--personal) { max-inline-size: var(--page-max-wide) }` (the `:not` keeps `/me` at
  its own width),
  `.layout { grid-template-columns: minmax(0, 2fr) minmax(22.5rem, 1fr) minmax(22.5rem, 1fr) }` and
  `.side { display: contents }`, so map and feed become the second and third columns. With `2fr` the
  board panel stays above 40rem at a 1600px viewport, so it keeps its full column set.
- `.page--narrow` becomes `.page--personal`: `display: grid; max-inline-size: var(--personal-max);
  gap: var(--s2)` (`var(--s3)` from `30rem`). Drop the `> [data-key] { display: contents }` rule: the
  keyed wrappers become the grid items, so `KeyedItem.className` can place them. Base:
  `.page--personal > * { display: grid; grid-column: 1 / -1; }` (the inner `display: grid` makes each
  wrapper's single child stretch to full width and full row height, as `display: contents` did).
  From `60rem`: `max-inline-size: var(--personal-max-wide)`,
  `grid-template-columns: repeat(2, minmax(0, 1fr))`, and
  `.page--personal > .page__half { grid-column: auto; }`. The wrappers now have boxes, so the keyed
  FLIP animation starts working on `/me` as a side effect; that is expected.
- `.side`: `display: grid; gap: var(--s2); align-content: start`; `var(--s4)` from `30rem`.
- `.mono`, `.muted`, `.hint` unchanged apart from tokens. Keep the reduced-motion reset as is.
- `.page` is never `display: contents` or shrink-to-fit, which the inline-size container requires.

Views and shells:

- `dashboardShell.ts`: render `stickyBarFrame` *before* the `.page` element, not inside it, so the
  fixed bar is never inside a query container. Update its test.
- `client/me/main.ts`: `page--narrow` → `page--personal` (three places); give the `tyresets` and
  `tyresnow` keyed items `className: "page__half"`. Everything else stays full width, so the
  in-race layout at ≥ 60rem is identity, battle, then tyre sets beside tyres now.
- `newsPage.ts`: the existing `<main>` gains `class="news-page__main"`; `newsPage.css` makes it the
  `page` container. `body.news-page` gets `max-inline-size: var(--measure); margin-inline: auto;
  padding-block-start: var(--s4); padding-block-end: calc(var(--s4) + env(safe-area-inset-bottom));
  padding-inline: max(var(--gutter), env(safe-area-inset-left)) max(var(--gutter),
  env(safe-area-inset-right))`. News pages have no panels, so they need no edge properties.

### Phase 3 — Components

Apply strategy rules 1–8 to every stylesheet: tokens and `rem` for every length (Phase 1 mapping),
logical properties, `:hover` inside `@media (hover: hover)`, and every width media query either
replaced by the edge properties (full-bleed differences) or rewritten as a mobile-first `@container`
query. Specific changes:

| Component | Change |
| --- | --- |
| `backLink` | `min-block-size: var(--target)`; `padding-inline: var(--edge-inset, 0)` (replaces the media query); hover gated. |
| `badge` | `gap`, padding and dot size in rem. |
| `banner` | tokens only. |
| `battle` | row `min-block-size: var(--target)`; rem; `text-align: end`. |
| `board` | See "Leaderboard" below. |
| `button` | `min-block-size: var(--target)`; `--small` uses `var(--target-compact)` (32px on fine pointers, was 36px; 44px on touch); hover gated (both `.button:hover` and `.button--ghost:hover`). `.button--plain` keeps `min-block-size: 0` (inline link style, exempt). |
| `chip` | `--step--3`; padding in rem. |
| `emptyState` | `min-block-size: 100dvh`; padding `max(var(--s6), env(safe-area-inset-top))` and likewise per side; icon `3.5rem`. |
| `feedItem` | Markup: `${props.chip ? `<span class="feed-item__chip">${chip(props.chip)}</span>` : ""}`; update the test. Base: `grid-template-columns: 3rem 1.25rem minmax(0, 1fr)`, `.feed-item__chip { grid-column: 3; }` (its own row under the body). From `@container panel (width >= 30rem)`: `grid-template-columns: 3rem 1.25rem minmax(0, 1fr) auto` and `.feed-item__chip { grid-column: auto; }`. Icon `1.25rem`. Note: between 960px and about 1400px the feed panel is under 30rem, so desktop uses the stacked chip too; that is intended. |
| `feedList` | none. |
| `filterPills` | pill `min-block-size: var(--target-compact)`. |
| `flagIcon` | none (SVG stroke widths are unitless). |
| `identity` | `.identity__stats` gets `flex-wrap: wrap`; rem. |
| `newsArticle` | headline `--step-4`, body `--step-1`; logical margins. |
| `newsCard` | hover gated; rem. |
| `newsList`, `newsMeta` | tokens only. |
| `newsPage` | Phase 2; nav links `min-block-size: var(--target-compact)` with `display: inline-flex; align-items: center`; hover gated. |
| `newsResultTable` | Move `overflow-x: auto` from the section to a new `<div class="news-result-table__scroll" role="region" aria-label="Race result" tabindex="0">` around the table. Table `border-collapse: separate; border-spacing: 0` (so sticky cells keep their borders). Sticky columns: `.news-result-table__table :is(th, td):nth-child(1) { position: sticky; inset-inline-start: 0; inline-size: 3rem; background: var(--panel); }` and `:nth-child(2)` with `inset-inline-start: 3rem`. The team `<span class="muted">` becomes `<span class="news-result-table__team">` with its own `color: var(--text-dim)` and `font-size: var(--step--1)`: `display: block` by default, `display: inline` from `@container page (width >= 30rem)`. Update the test for the wrapper, its attributes and the class. |
| `note` | tokens only. |
| `panel` | `container: panel / inline-size`; `padding: var(--space-panel)`; `border: 1px solid var(--border)` then `border-inline-width: var(--edge-border, 1px)`; `border-radius: var(--edge-radius, var(--radius))`. No query. |
| `panelHead` | tokens only. |
| `sessionHeader` | `padding-block: var(--s3); padding-inline: var(--edge-inset, 0)` (replaces the media query); title `--step-2`; `margin-inline-start: auto` for the side. |
| `skeleton` | heights in rem. |
| `stat` | `text-align: end`/`start`; lg value `--step-3`. |
| `statGrid` | `repeat(auto-fit, minmax(min(100%, 7rem), 1fr))`. |
| `stickyBar` | `min-block-size: calc(var(--sticky-height) + env(safe-area-inset-top))` (border-box, so the notch padding does not eat the bar); `padding-block-start: env(safe-area-inset-top)`; inline padding `max(var(--s3), env(safe-area-inset-left))` / right; `backdrop-filter: blur(0.375rem)`. |
| `teamBar`, `teamLogo`, `trackDot`, `tyre`, `tyreRow`, `tyreWear` | rem / tokens only (`tyre` glyph `--step--4`; `tyreWear` `max-inline-size: 17.5rem`). |
| `trackStatus` | `border-radius: var(--edge-radius-sm, var(--radius-sm))` (replaces the media query). |
| `tyreButton` | `min-inline-size: var(--target-dense); min-block-size: var(--target-dense)`. It stays 2rem on touch so it never overflows its 2rem/2.4rem board track. |

#### Leaderboard (`board.css`, `board.ts`)

- The board queries `@container panel`, not the viewport.
- Rename the `board__desktop` class to `board__wide` and the `cell()` option `desktop` to `wide`
  (in `board.ts`, `board.css` and tests): it now means "shown when the panel is wide", not "shown on
  a desktop".
- Mobile-first rewrite, in this order, no `!important`:
  - Base: today's narrow `--cols` sets; `.board__wide { display: none; }`;
    `.board:not(.board--final)[data-kind="qualifying"] .board__status,
    .board:not(.board--final)[data-kind="practice"] .board__status { display: none; }`;
    `.board__sub-status` visible (no rule needed); `.board__logo { display: none; }`.
  - `@container panel (width >= 30rem)`: `.board__logo { display: contents; }`.
  - `@container panel (width >= 40rem)`, last in the file: today's wide `--cols` sets;
    `.board__wide { display: revert; }` (wide cells set no other `display`, and a grid item's
    `inline` blockifies); the same two qualifying/practice status selectors with
    `{ display: flex; }` (same specificity as the hide rule, later in the file); and
    `.board__sub-status { display: none; }`.
- Small phones: at 320px the narrow race board leaves under 20px for the driver name today. In
  `board.ts` `driverCell`, wrap the logo as `<span class="board__logo">${teamLogo(...)}</span>` (a
  board-owned class, because `board.css` may not style `.team-logo`), hidden below a 30rem panel as
  above. The narrow live race tracks become `1.8rem minmax(0, 1fr) 4.2rem 2rem 4.8rem` (the
  4.8rem status track fits the widest chip, `OVERTAKE`, about 4.7rem, which overflows today's 4.2rem
  track; the 4.2rem gap track fits `+123.456`, about 3.9rem). The row's `column-gap` becomes
  `var(--s1)` in the base and `0.375rem` from `@container panel (width >= 40rem)`. At 320px this
  leaves the driver name about 3.4rem.
- `.board__gap-toggle`: `min-block-size: var(--target-compact)`; hover gated. Base
  `white-space: normal` so `INTERVAL ⇄` / `TO AHEAD ⇄` (about 4.9–5.1rem) wrap onto two lines in
  the 4.2rem narrow gap track and the head row grows; `white-space: nowrap` again inside
  `@container panel (width >= 40rem)`.
- Convert `6px`, `42px`, `40px`, `32px`, `-6px` and friends to rem; the `.board__name` fixed
  `height`/`line-height` become `min-block-size: 2.5rem; line-height: 2.5rem`.

### Phase 4 — View CSS and behaviour (`client/`)

- `client/dashboard/map.css`: rem and logical properties. `.car-dot { inset: 0 auto auto 0;
  width: 1.125rem; height: 1.125rem; translate: -50% -50%; font-size: var(--step--4); }` (physical
  `inset` on purpose: JS places it by x/y). `.corner-num` uses
  `font: 700 var(--map-label-size) Arial, sans-serif`; `drop-shadow(0 0 0.3rem …)`; `.no-map`
  `min-block-size: 10rem`.
- `client/dashboard/map.ts`: delete `HALF_DOT`; the transform is just the scaled point (CSS
  `translate` centres the dot and composes with the inline `transform`). Replace both the `window`
  `resize` and `orientationchange` listeners with one `ResizeObserver` on `this.container`,
  disconnected in `destroy()`, so any column change (tier switch, rotation, window resize)
  re-measures.
- `test/client/map.test.ts`: the workers test environment has no `ResizeObserver`, so `stubDom()`
  installs a stub class with `observe`/`disconnect` counters; the "no listeners once destroyed" test
  also asserts `disconnect` was called; update any assertion on the translate offset.
- `client/shared/tip.css`: `max-inline-size: min(16.25rem, calc(100dvi - 1rem))`; rem padding.
- `client/shared/tip.ts`: keep one `matchMedia("(hover: hover)")` query object and check `.matches`
  inside the handlers instead of once at start-up, so a hybrid device switching input mode behaves.
  Also hide the tip on `resize`.

### Phase 5 — Guards and documentation

Add `test/ui/responsive.test.ts`, reading every stylesheet through `test/ui/sources.ts` (add a small
brace-matching helper there to extract `@media`/`@container` blocks and their preludes). One `it`
per rule, each listing offending `file: snippet` pairs like the existing guards:

1. In `@media`/`@container` preludes (not declarations or selectors), width conditions are
   `width >= <n>rem` with `n` in `[30, 40, 60, 100]`; no `min-width`, `max-width`, `<`, `<=`, or a
   bare `>` (match `/<|>(?!=)/` on the prelude).
2. `@media` preludes outside `ui/base.css` contain only `hover`, `any-hover`, `pointer`,
   `any-pointer`, `prefers-reduced-motion`.
3. Every `@container` names `page` or `panel`; `container`/`container-type`/`container-name` are
   declared only in `ui/base.css`, `panel.css` and `newsPage.css`.
4. Outside `tokens.css`, `font-size` is `var(--step-…)`, `inherit` or an `em` value, and a `font`
   shorthand is `inherit` or its size is `var(--step-…)`/`var(--map-label-size)` (base `body` uses
   `var(--step-0) / 1.4 …`; base `button` and `.board__gap-toggle` use `inherit`).
5. No `px` value above `2px` outside `tokens.css`.
6. No `vh` unit.
7. Every `:hover` is inside a `@media (hover: hover)` block.
8. No property whose name is `left`, `right`, `top` or `bottom` or contains `-left`, `-right`,
   `-top` or `-bottom`, and no `text-align: left|right`. After stripping comments, match property
   names with `/(?:^|[;{\s])((?:[a-z]+-)*(?:left|right|top|bottom)(?:-[a-z]+)*)\s*:/gm`. This never
   flags `inset`, `border-radius`, `border-inline-width`, `border-collapse`, `background-position`
   or `scroll-padding-block-start`.
9. No `@layer` in source files; `!important` only inside `base.css`'s `prefers-reduced-motion` block.

Update `.claude/rules/web-ui.md` with a concise "Responsive" section stating rules 1–8, the
breakpoint table and the edge properties, and pointing at `test/ui/responsive.test.ts`. Amend the
existing line "`ui/base.css` holds the page layout and the `mono`/`muted`/`hint` utilities, nothing
else" to include element defaults, `:focus-visible` and the edge properties.

### Phase 6 — Verification (not committed)

- `npm test --workspaces`, `npm run typecheck --workspaces`, `npm run build` in `code/web`.
- A throwaway Playwright script in the scratchpad (Playwright and Chromium are preinstalled; do not
  install them): serve `code/web/public` statically, answer
  `/api/live`, `/api/positions` and `/api/me` with fixture JSON (a live race with 22 cars, a live
  qualifying session, an ended race with classification; `/me` live and finished), and render the
  news index and an article by calling `renderNewsIndex`/`renderArticle` with fixtures (bundle
  `worker/newsPages.ts` with the repo's esbuild to import it from Node). For widths
  320, 375, 414, 768, 1024, 1280, 1440, 1920 and 2560 (plus 844×390 landscape phone), assert
  `document.documentElement.scrollWidth <= innerWidth` on every page and screenshot each. Look at
  the screenshots; in particular confirm the three-column dashboard at 1920px, and assert every
  `.board__name` is at least 3rem wide at 320px and at least 6rem at 1024px. Check clipping with
  bounding boxes, not `scrollWidth` (an end-aligned cell overflows toward the start, which
  `scrollWidth` does not count): for every cell of every `.board__row`, each child's rect lies inside
  the cell's rect within 0.5px, skipping children whose rect has zero width and zero height
  (`display: none`/`contents`). The race fixture must include an `OVERTAKE` status, a `+2 LAPS` gap, a
  `+123.456` gap, two-digit positions and the longest real driver name. Run 375 once more with
  `hasTouch: true, isMobile: true` to check the coarse-pointer target sizes cause no overflow.
- Larger default font: repeat 375 and 1280 after setting the browser's default font size, not the
  root's, so media queries move too: `const cdp = await context.newCDPSession(page); await
  cdp.send("Page.setFontSizes", { fontSizes: { standard: 32, fixed: 26 } })` before navigating.
  Nothing may overflow.
- Report the results in the PR description.

### Phase 7 — Clean up

Delete this plan file (the repo removes plans once implemented; the rule doc and guards carry the
strategy forward).

## Risks

- **Inline-size containment.** `container-type: inline-size` stops an element sizing from its
  content inline. `.page`, `.panel` and `.news-page__main` always take their width from their parent,
  so this is safe; it is the reason the rule limits containers to those three.
- **Fixed elements inside containers.** Avoided by moving the sticky bar out of `.page` (Phase 2);
  the tooltip already lives on `body`.
- **Visual drift.** Converting `px` to `rem` is identical at the default 16px root. Fluid steps 1–3
  top out at today's sizes, so they only shrink on phones; only the article headline grows on wide
  screens. Deliberate changes: the board at 960–1100px gets its narrow column set instead of a
  crushed wide one; the board hides team logos below a 30rem panel; three columns above 1600px;
  `/me` in two columns above 960px; feed chips stack under the text in a feed panel under 30rem
  (which includes desktop between 960px and about 1400px); `.button--small` is 32px on fine pointers
  (was 36px).
