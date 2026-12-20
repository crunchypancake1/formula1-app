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
   - `container-type`/`container` is declared in exactly three places: `.page` (`ui/base.css`),
     `.news-page__main` (`newsPage.css`), both named `page`, and `.panel` (`panel.css`), named
     `panel`.
   - Any stylesheet may use the capability and preference media features `hover`, `any-hover`,
     `pointer`, `any-pointer` and `prefers-reduced-motion`.
4. **Units.**
   - Font sizes come from the type scale: `font-size: var(--step-n)`, `inherit`, or a relative `em`.
     No literal `px`/`rem` font size outside `tokens.css`.
   - Lengths are `rem`, `em`, `%`, `ch`, `fr`, container units or tokens. A literal `px` value larger
     than `2px` (hairline borders and outlines) appears only in `tokens.css`.
   - No `vh`; use `dvh` (fills the visible area) or `svh`.
5. **Fluid where it matters.** Steps 1–4 of the type scale, the page gutter and panel padding are
   `clamp(min, rem + vi, max)` between a 20rem and a 90rem viewport. Small text (steps −4…0) stays
   fixed: data-dense tables must not shrink on phones.
6. **Input.** `:hover` appears only inside `@media (hover: hover)`. Interactive elements are at least
   `var(--target-dense)` (2rem, rising to 2.75rem under `any-pointer: coarse`) and primary actions at
   least `var(--target)` (2.75rem). A global `:focus-visible` outline is never removed.
7. **Logical properties.** No `left`/`right`/`top`/`bottom` sides in property names
   (`margin-left`, `padding-top`, `border-bottom`, `left:` …) and no `text-align: left|right`; use
   `inline`/`block` and `start`/`end`. `width`/`height` stay as they are (common practice; not part of
   the rule).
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
--target-dense: 2rem;

--focus: var(--link);
--map-label-size: 12px;
```

Add `@media (any-pointer: coarse) { :root { --target-dense: var(--target); } }` at the end of the
file. `--map-label-size` stays `px` because it sizes SVG text in viewBox units.

Old → new type mapping, applied everywhere: `--fs-12` → `--step--2`, `--fs-13` → `--step--1`,
`--fs-15` → `--step-0`, `--fs-18` → `--step-1`, `--fs-24` → `--step-2`, `--fs-32` → `--step-3`;
literal `0.6875rem` → `--step--3`; `0.62rem` (tyre glyph) and `9px` (car dot) → `--step--4`;
`1.0625rem` (article body) → `--step-1`. The news article headline moves up to `--step-4`. Remove
the `--fs-*` tokens.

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

- `html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }`.
- `body { min-height: 100dvh; … }` (was `100vh`).
- `:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }`.
- `.page`: `container: page / inline-size; max-inline-size: var(--page-max); margin-inline: auto;`
  padding: block-start `var(--s4)`, block-end `calc(var(--s8) + env(safe-area-inset-bottom))`,
  inline `env(safe-area-inset-left)` / `env(safe-area-inset-right)` (full-bleed on phones). From
  `width >= 30rem`, inline padding becomes `max(var(--gutter), env(safe-area-inset-left))` and the
  same for right.
- `.layout`: one column with `gap: var(--s2)`; from `30rem`, `gap: var(--s4)`. From `60rem`,
  `grid-template-columns: minmax(0, 1.5fr) minmax(22.5rem, 1fr); align-items: start`. From `100rem`,
  `.page { max-inline-size: var(--page-max-wide) }`,
  `.layout { grid-template-columns: minmax(0, 1.6fr) minmax(22.5rem, 1fr) minmax(22.5rem, 1fr) }` and
  `.side { display: contents }`, so map and feed become the second and third columns.
- `.page--narrow` becomes `.page--personal`: a grid, `max-inline-size: var(--personal-max)`,
  `gap: var(--s2)` (`var(--s3)` from `30rem`), every child spanning `1 / -1`. From `60rem`:
  `max-inline-size: var(--personal-max-wide)`, `grid-template-columns: repeat(2, minmax(0, 1fr))`,
  and `.page__half` children span one column. Drop the `> [data-key] { display: contents }` rule: the
  keyed wrappers become the grid items, so `KeyedItem.className` can place them.
- `.side`: `display: grid; gap: var(--s2); align-content: start`; `var(--s4)` from `30rem`.
- `.mono`, `.muted`, `.hint` unchanged apart from tokens. Keep the reduced-motion reset as is.

Views and shells:

- `dashboardShell.ts`: render `stickyBarFrame` *before* the `.page` element, not inside it, so the
  fixed bar is never inside a query container. Update its test.
- `client/me/main.ts`: `page--narrow` → `page--personal` (three places); give the `tyresets` and
  `tyresnow` keyed items `className: "page__half"`. Everything else stays full width, so the
  in-race layout at ≥ 60rem is identity, battle, then tyre sets beside tyres now.
- `newsPage.ts`: wrap the content in `<main class="news-page__main">`; `newsPage.css` makes it the
  `page` container. `body.news-page` gets `max-inline-size: var(--measure)`,
  `padding-inline: max(var(--gutter), env(safe-area-inset-left))` / right, and block-end padding
  with `env(safe-area-inset-bottom)`.

### Phase 3 — Components

Apply strategy rules 1–8 to every stylesheet: tokens and `rem` for every length (Phase 1 mapping),
logical properties, `:hover` inside `@media (hover: hover)`, width media queries rewritten as
`@container` queries mobile-first. Specific changes:

| Component | Change |
| --- | --- |
| `backLink` | `min-block-size: var(--target)`; base `padding-inline: var(--s3)`, `0` from `@container page (width >= 30rem)`; hover gated. |
| `badge` | `gap`, padding and dot size in rem. |
| `banner` | tokens only. |
| `battle` | row `min-block-size: var(--target)`; rem; `text-align: end`. |
| `board` | See "Leaderboard" below. |
| `button` | `min-block-size: var(--target)`; `--small` uses `var(--target-dense)`; hover gated (both `.button:hover` and `.button--ghost:hover`). |
| `chip` | `--step--3`; padding in rem. |
| `emptyState` | `min-block-size: 100dvh`; padding adds `env(safe-area-inset-*)`; icon `3.5rem`. |
| `feedItem` | Base: `grid-template-columns: 3rem 1.25rem minmax(0, 1fr)`, the chip on its own row under the body (`grid-column: 3`). From `@container panel (width >= 30rem)`: today's four columns with the chip in the fourth. Icon `1.25rem`. Give the chip slot a class (`feed-item__chip`) so the grid can place it. |
| `feedList` | none. |
| `filterPills` | pill `min-block-size: var(--target-dense)`. |
| `flagIcon` | none (SVG stroke widths are unitless). |
| `identity` | `.identity__stats` gets `flex-wrap: wrap`; rem. |
| `newsArticle` | headline `--step-4`, body `--step-1`; logical margins. |
| `newsCard` | hover gated; rem. |
| `newsList`, `newsMeta` | tokens only. |
| `newsPage` | Phase 2; nav links `min-block-size: var(--target-dense)` with `display: inline-flex; align-items: center`; hover gated. |
| `newsResultTable` | Move `overflow-x: auto` from the section to a new `<div class="news-result-table__scroll" role="region" aria-label="Race result" tabindex="0">` around the table. First two columns sticky (`position: sticky`, `inset-inline-start: 0` and `3rem`; first column `inline-size: 3rem`; background `var(--panel)`). Team name gets its own class `news-result-table__team` (muted, `display: block` below `@container page (width >= 30rem)`, inline above). Update the test for the new wrapper and class. |
| `note` | tokens only. |
| `panel` | `container: panel / inline-size`. Base (phone): no inline borders, no radius, `padding: var(--space-panel)`. From `@container page (width >= 30rem)`: full border and `--radius`. |
| `panelHead` | tokens only. |
| `sessionHeader` | base `padding: var(--s3)`; from `@container page (width >= 30rem)`: `padding-block: var(--s3); padding-inline: 0`; title `--step-2`; `margin-inline-start: auto` for the side. |
| `skeleton` | heights in rem. |
| `stat` | `text-align: end`/`start`; lg value `--step-3`. |
| `statGrid` | `repeat(auto-fit, minmax(min(100%, 7rem), 1fr))`. |
| `stickyBar` | `min-block-size: 3rem`; `padding-block-start: env(safe-area-inset-top)`; inline padding `max(var(--s3), env(safe-area-inset-left))` / right; `backdrop-filter: blur(0.375rem)`. |
| `teamBar`, `teamLogo`, `trackDot`, `tyre`, `tyreRow`, `tyreWear` | rem / tokens only (`tyre` glyph `--step--4`; `tyreWear` `max-inline-size: 17.5rem`). |
| `trackStatus` | base `border-radius: 0`; `var(--radius-sm)` from `@container page (width >= 30rem)`. |
| `tyreButton` | `min-inline-size` and `min-block-size: var(--target-dense)`. |

#### Leaderboard (`board.css`, `board.ts`)

- The board queries `@container panel`, not the viewport.
- Rename the `board__desktop` class to `board__wide` (in `board.ts`, `board.css` and tests): it now
  means "shown when the panel is wide", not "shown on a desktop".
- Mobile-first rewrite. Base: today's narrow `--cols` sets, `.board__wide { display: none }`, the
  qualifying/practice live `board__status` hidden, `.board__sub-status` shown. From
  `@container panel (width >= 40rem)`: today's wide `--cols` sets, `.board__wide { display: revert }`,
  status shown, sub-status hidden. No `!important`: order the rules so the container block comes last.
- `.board__gap-toggle`: `min-block-size: var(--target-dense)`; hover gated.
- Convert `6px`, `42px`, `40px`, `32px`, `-6px` and friends to rem; the `.board__name` fixed
  `height`/`line-height` become `min-block-size: 2.5rem; line-height: 2.5rem`.

### Phase 4 — View CSS and behaviour (`client/`)

- `client/dashboard/map.css`: rem and logical properties (`.car-dot { inset-block-start: 0;
  inset-inline-start: 0; inline-size: 1.125rem; block-size: 1.125rem; translate: -50% -50%; font-size:
  var(--step--4) }`); `.corner-num` uses `font: 700 var(--map-label-size) Arial, sans-serif`;
  `drop-shadow(0 0 0.3rem …)`; `.no-map` `min-block-size: 10rem`.
- `client/dashboard/map.ts`: delete `HALF_DOT`; the transform is just the scaled point (CSS
  `translate` centres the dot). Replace the `window` `resize` listener with a `ResizeObserver` on the
  map wrapper, disconnected in `destroy()`, so a column change (tier switch, rotation) re-measures.
  Update `test/client/map.test.ts` if it asserts the offset.
- `client/shared/tip.css`: `max-inline-size: min(16.25rem, calc(100vw - 1rem))`; rem padding.
- `client/shared/tip.ts`: keep one `matchMedia("(hover: hover)")` query object and check `.matches`
  inside the handlers instead of once at start-up, so a hybrid device switching input mode behaves.
  Also hide the tip on `resize`.

### Phase 5 — Guards and documentation

Add `test/ui/responsive.test.ts`, reading every stylesheet through `test/ui/sources.ts` (add a small
brace-matching helper there to extract `@media`/`@container` blocks and their preludes). One `it`
per rule, each listing offending `file: snippet` pairs like the existing guards:

1. Width queries use `width >=` with a value from `[30, 40, 60, 100]rem`; no `min-width`,
   `max-width`, `<`, `<=` or `>`.
2. `@media` preludes outside `ui/base.css` contain only `hover`, `any-hover`, `pointer`,
   `any-pointer`, `prefers-reduced-motion`.
3. Every `@container` names `page` or `panel`; `container`/`container-type`/`container-name` are
   declared only in `ui/base.css`, `panel.css` and `newsPage.css`.
4. `font-size` and the size in a `font` shorthand are `var(--step-…)`, `var(--map-label-size)`,
   `inherit` or `em`, outside `tokens.css`.
5. No `px` value above `2px` outside `tokens.css`.
6. No `vh` unit.
7. Every `:hover` is inside a `@media (hover: hover)` block.
8. No physical side properties or `text-align: left|right` (rule 7's list).
9. No `@layer` in source files; `!important` only inside `base.css`'s `prefers-reduced-motion` block.

Update `.claude/rules/web-ui.md` with a concise "Responsive" section stating rules 1–8 and the
breakpoint table, and pointing at `test/ui/responsive.test.ts`.

### Phase 6 — Verification (not committed)

- `npm test --workspaces`, `npm run typecheck --workspaces`, `npm run build` in `code/web`.
- A throwaway Playwright script in the scratchpad: serve `code/web/public` statically, answer
  `/api/live`, `/api/positions` and `/api/me` with fixture JSON (a live race with 22 cars, a live
  qualifying session, an ended race with classification; `/me` live and finished), and render the
  news index and an article by calling `renderNewsIndex`/`renderArticle` with fixtures. For widths
  320, 375, 414, 768, 1024, 1280, 1440, 1920 and 2560 (plus 844×390 landscape phone), assert
  `document.documentElement.scrollWidth <= innerWidth` on every page and screenshot each. Look at
  the screenshots; in particular confirm the board's driver names are visible at 1024px and the
  three-column dashboard at 1920px. Repeat 375 and 1280 with a 200% root font size
  (`document.documentElement.style.fontSize = "200%"`, standing in for a larger browser default) to
  check nothing overflows when the user enlarges text.
- Report the results in the PR description.

### Phase 7 — Clean up

Delete this plan file (the repo removes plans once implemented; the rule doc and guards carry the
strategy forward).

## Risks

- **Inline-size containment.** `container-type: inline-size` stops an element sizing from its
  content inline. `.page`, `.panel` and `.news-page__main` always take their width from their parent,
  so this is safe; it is the reason the rule limits containers to those three.
- **Fixed elements inside containers.** Avoided by moving the sticky bar out of `.page` (Phase 2) and
  the tooltip already lives on `body`.
- **Visual drift.** Converting `px` to `rem` is identical at the default 16px root; fluid steps 1–4
  are slightly smaller on phones and slightly larger on wide screens by design. Everything else should
  look the same at today's tested widths, except the deliberate fixes (board at 960–1100px, full-width
  layouts above 1600px, `/me` two columns above 960px).
