---
paths:
  - "code/web/ui/**"
  - "code/web/client/**"
  - "code/web/worker/newsPages.ts"
  - "code/web/worker/shell.ts"
---

Markup comes from `code/web/ui/components/`, not from a view. Before writing HTML in `client/` or
`worker/newsPages.ts`, look in `ui/components/index.ts`: compose what exists, or add a component.

A component is a folder `ui/components/<name>/` holding `<name>.ts`, `<name>.css` (optional) and
`<name>.test.ts`, and is re-exported from `ui/components/index.ts`.

- A function returns an HTML string, takes one typed props object, and has no DOM access (`ui/`
  is type-checked without the DOM lib). Variants are string-literal unions.
- Every supplied string goes through `escapeHtml` (`ui/escape.ts`); the test covers a `<script>` prop.
- Class names are BEM under the folder's kebab-case name: `.tyre-wear`, `.tyre-wear__corner`,
  `.tyre-wear--x`. A stylesheet may define only its own namespace, and no class is defined twice.
  `ui/base.css` holds the page layout, the element defaults, `:focus-visible`, the edge properties and
  the `mono`/`muted`/`hint` utilities, nothing else.
- Colours live in `ui/tokens.css` as custom properties; no hex, `rgb()` or `hsl()` anywhere else.
  `ui/theme.ts` mirrors `--bg` for `<meta name="theme-color">`.
- A dynamic value reaches CSS through a custom property on the element
  (`style="--team: ..."`); `style=` sets nothing else, and views never use it.
- Views (`client/`) hold behaviour and data mapping, build props, call components, and use only
  `div`, `span`, `section`, `ul` and `li` themselves. The track map and tooltip keep their CSS
  in `client/dashboard/map.css` and `client/shared/tip.css`.
- `test/ui/guards.test.ts` enforces all of this and fails the build.

## Responsive

`test/ui/responsive.test.ts` enforces rules 1–8; the stylesheets are bundled by `build.mjs` into
`@layer tokens, base, components, views`.

1. Mobile-first: unqueried rules are the narrowest layout. Width queries use range syntax with `>=`
   only (`@container panel (width >= 40rem)`); no `max-width`, `<` or `min-width:`.
2. One scale: `30rem` (panels get borders and radius, rows un-stack), `40rem` (a container wide
   enough for the full leaderboard), `60rem` (two page columns), `100rem` (three page columns).
3. Only `ui/base.css` uses width `@media`, for page structure. Components use `@container` against
   the named container `page` or `panel`, never their own element. `container` is declared only on
   `.page` (`base.css`), `.news-page__main` (`newsPage.css`) and `.panel` (`panel.css`). Whether a
   page runs edge to edge reaches components as inherited custom properties set on `.page`:
   `--edge-radius`, `--edge-radius-sm`, `--edge-border`, `--edge-inset`. Any stylesheet may use the
   `hover`, `any-hover`, `pointer`, `any-pointer` and `prefers-reduced-motion` media features.
4. Units: font sizes are `var(--step-n)`, `inherit` or `em`; lengths are `rem`, `em`, `%`, `ch`, `fr`,
   `vi`/`dvi`, container units or tokens. A `px` value above `2px` lives only in `tokens.css`. No `vh`;
   use `dvh` or `svh`.
5. Type steps 1 to 4, the page gutter and the panel padding are fluid `clamp(min, rem + vi, max)`;
   steps -4 to 0 stay fixed so dense tables do not shrink on phones.
6. Input: `:hover` only inside `@media (hover: hover)`. Primary actions are at least `var(--target)`
   tall; compact controls at least `var(--target-compact)` (2rem, `var(--target)` under
   `any-pointer: coarse`); controls in a fixed grid track at least `var(--target-dense)`. The
   `:focus-visible` outline is never removed.
7. Logical properties only (`margin-inline`, `padding-block-start`, `inset-inline-start`,
   `text-align: start|end`). The one exception is `.car-dot`, placed from JS x/y with `inset`.
8. No `@layer` in source files and no `!important` outside the `prefers-reduced-motion` reset.
