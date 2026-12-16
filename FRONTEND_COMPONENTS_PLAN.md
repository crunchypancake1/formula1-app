# Frontend component library and style structure

Plan for `code/web`. Scope: a real component layer and a single source of truth for styles, both
protected by automated checks. Out of scope: Storybook, visual regression, a UI framework.

## Problem

The dashboard, `/me` page and `/news` pages are about 1,900 lines of vanilla TypeScript that build
HTML strings, styled by one 357-line `client/styles.css`. Components exist only implicitly:

- `tyreIconHtml`, `teamLogoHtml`, `trackStatusHtml` and `feedIconHtml` are real components, but they
  live in `client/shared/` and `client/dashboard/` next to unrelated helpers.
- Patterns are re-typed inline. `class="panel"` is hand-written in 8 places, `class="muted"` in 9,
  and views carry about 126 hard-coded class strings in total.
- Nothing tells an author, human or agent, which pieces are reusable, so new markup gets invented.
- Colours leak outside the stylesheet: `#fff`, `#111`, `#3a3a46` and `#4b4b5a` appear in
  `styles.css` rules, and flag SVGs in `icons.ts` carry raw hex.

The goal is a codebase where the obvious move is to compose existing components, and where
bypassing them fails the build.

## Target layout

```
code/web/
  ui/
    tokens.css                  custom properties only
    base.css                    reset, body, typography, utility classes
    components/
      panel/
        panel.ts                export function panel(props): string
        panel.css
        panel.test.ts
      tyre/ ...
      index.ts                  re-exports every component
  client/                       views only: dashboard/, me/, shared/ (non-UI helpers)
  worker/                       shell.ts, newsPages.ts import from ../ui
```

Decisions:

- `ui/` sits at the `web/` root, not under `client/`, because `worker/newsPages.ts` renders HTML on
  the server and must use the same components. `client/tsconfig.json` and `web/tsconfig.json` both
  add `ui/**/*.ts` to `include`.
- Components stay plain functions returning an HTML string, exactly like `tyreIconHtml` today. No
  framework, no build change to how views render.
- One folder per component. A component owns its markup, its CSS and its test. Nothing else may
  style its classes.
- `escapeHtml` moves from `client/shared/format.ts` to `ui/escape.ts`, since every component
  needs it.

## Component conventions

- File name equals folder name in camelCase; the exported function equals the folder name.
- Props are a single typed object with an exported `XProps` type. Variants are string-literal unions
  (`tone: "grey" | "amber" | ...`), never free strings.
- Every user-supplied string passes through `escapeHtml`; only the component builds markup.
- Class names are namespaced by component (`.tyre`, `.tyre--soft`), so a class maps to exactly one
  component. Utilities live in `base.css` and are a short, closed list.
- Components compose other components by calling them, not by repeating their markup.
- Dynamic values (team colours, widths) go through CSS custom properties set on the element
  (`style="--team: #..."`), consumed by the component's CSS. No other inline `style=`.

## Phases

Each phase is its own PR and leaves the app visually unchanged.

### Phase 1: tokens and CSS split

1. Create `ui/tokens.css` with the variables from `:root` today, plus the missing ones:
   `--border-strong` (#3a3a46), `--tip-bg`, `--map-sc`, `--map-red`, `--map-label`, `--pit-text`,
   `--purple-text`, `--shadow-tip`, `--radius-xs/sm/md/pill`, `--team-*` for the 12 liveries.
2. Create `ui/base.css` from the reset, `body`, headings, links, `.mono`, `.muted`, `.hint`,
   reduced-motion rule and the page-layout classes (`.page`, `.layout`, `.side`).
3. Move each component's rules out of `styles.css` as part of Phase 2; until then the remainder stays
   in `client/styles.css` so phase 1 can ship alone.
4. Replace every raw hex in rules with a token. `#fff` and `#111` ink on badges and flags become
   `--on-accent` and `--on-signal`.
5. `build.mjs` concatenates `tokens.css`, `base.css`, `ui/components/**/*.css`, then the remainder,
   into `public/build/styles.css`, in that fixed order. Output file name is unchanged so
   `shell.ts` and `newsPages.ts` need no edit.

Acceptance: build output renders identically (see Verification); `rg '#[0-9a-fA-F]{3,8}' ui client
--glob '*.css'` matches only `tokens.css`.

### Phase 2: component extraction

Order by reuse, smallest first. Each step: create the folder, move the CSS rules, replace every call
site, delete the old inline markup, add the test.

| Component | Replaces | Notes |
| --- | --- | --- |
| `escape` helper | `escapeHtml` in `shared/format.ts` | move, update imports |
| `tyre` | `tyreIconHtml` | variants soft, medium, hard, inter, wet, unknown |
| `teamLogo`, `teamBar` | `teamLogoHtml`, inline `.team-bar` | takes team name, resolves colour/slug |
| `badge` | `.badge.live/.finished` in `header.ts` | live and finished |
| `trackStatus` | `trackStatusHtml`, `.sticky-dot` | includes the sticky-bar dot variant |
| `chip` | `.chip.*` in `feed.ts` | tone union |
| `statusPill` | `.status.*` in `boardRows.ts` | pit, dnf, penalty, overtake, push |
| `flagIcon` | `icons.ts` | colours via tokens |
| `panel` | 8 inline `class="panel"` | optional title, optional header slot |
| `stat` | hero value/label, identity stats, result grid | label plus value, alignment variant |
| `emptyState` | `.empty` blocks, retry buttons | icon, heading, message, optional action |
| `button`, `buttonLink` | `.retry`, `.cta`, `.your-race`, `.show-all` | one control family with variants |
| `filterPill` | `.filter` | on/off state |
| `boardRow` | rows in `boardRows.ts` | composes tyre, teamBar, statusPill; layout CSS lives here |
| `feedItem` | `.feed-item` in `feed.ts` | composes flagIcon, chip |
| `battleRow`, `tyreRow` | `/me` page rows | |
| `newsCard`, `newsResultTable` | `newsPages.ts` | server-rendered |

Left out on purpose: the track map (`client/dashboard/map.ts`), car dots and the tooltip. They are
behaviour (positioning, polling), not reusable markup; they keep their own CSS under `client/` with
the same token rule applied. Revisit after the library exists.

Acceptance after each step: no view file contains the replaced markup; the matching CSS rules are
gone from `client/styles.css`.

### Phase 3: guards

Add `test/ui/guards.test.ts`, run by the existing `npm test`. It reads sources with
`import.meta.glob(..., { query: "?raw", eager: true })` so it works inside the Workers vitest pool
(no `fs`). Verify this in the first commit; if the pool rejects it, move the guards to a second
vitest project with the `node` environment and add it to the workspace `test` script.

Checks:

1. **No raw colours.** Any `#rgb[a]`, `rgb()`, `hsl()` outside `ui/tokens.css`, in `ui/**/*.css`,
   `ui/**/*.ts`, `client/**` and `worker/newsPages.ts`, fails. Explicit allow-list for
   `client/shared/teams.ts` (the livery table is data) with a size cap so it can't grow.
2. **Class names resolve.** Collect every class selector defined across `base.css` and
   `ui/components/**/*.css`; every `class="..."` token found in `client/**` and `worker/**` must be in
   that set. Catches invented one-off classes.
3. **Class ownership.** A component CSS file may only define selectors that start with its own
   namespace; `base.css` may not define a component-namespaced class.
4. **No inline styles.** `style=` in views fails; in `ui/` it may only set custom properties
   (`style="--x: ..."`).
5. **No markup in views.** Views may not contain an HTML tag literal other than the layout
   containers in a small allow-list (`div`, `span`, `section`, `ul`, `li`); everything else must come
   from a component call. Starts as a warning count that ratchets down: the test asserts the count is
   `<=` a recorded ceiling and fails if it rises.
6. **Every component is tested.** Each `ui/components/*/` folder must contain `*.test.ts`, and
   `ui/components/index.ts` must export it.
7. **Escaping.** The component test template asserts that a prop containing `<script>` is escaped.

### Phase 4: finish

- Delete `client/styles.css` once empty; point `build.mjs` at the final file list.
- Update `shell.ts` and `newsPages.ts` `theme-color` to read from a single constant.
- Delete the `client/shared/*Html` helpers that moved.
- Remove the temporary ratchet ceiling for hex colours (should be zero).

## Verification

No visual-regression tooling is in scope, so protect against accidental change manually:

1. Before Phase 1, capture screenshots with the pre-installed Playwright of: dashboard (live,
   finished, qualifying), `/me`, `/news` list and article, at 1280px and 390px widths. Use fixtures
   already in `test/fixtures.ts` through a small throwaway script; keep the images in the PR, not the
   repo.
2. Repeat after each phase and compare by eye or with a pixel diff.
3. `npm test --workspaces` and `npm run typecheck --workspaces` before each push (per the repo
   `CLAUDE.md`).

## Risks and decisions

- **Class rename churn.** Moving to namespaced class names (`.tyre--soft`) touches every call site
  and any test asserting on classes. Mitigation: do it per component inside its own commit.
- **Workers vitest pool and the guards.** See Phase 3; the fallback is a node project.
- **Over-extraction.** A component needs at least two real call sites or a clearly reusable role
  (button, panel). Single-use markup stays in the view until a second use appears.
- **Deploy.** The Worker's watch paths include `web/`; `ui/` is inside it, so a push redeploys. No
  config change needed.

## Definition of done

- `client/styles.css` is gone; styles live in `ui/`.
- Views contain no component-level markup or class strings; the ratchet ceiling is at the agreed
  floor.
- All guards pass in CI, and adding a component without a test, or a class without an owner, fails.
- App renders identically before and after on the screenshot set.
