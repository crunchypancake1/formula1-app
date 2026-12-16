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
  `ui/base.css` holds the page layout and the `mono`/`muted`/`hint` utilities, nothing else.
- Colours live in `ui/tokens.css` as custom properties; no hex, `rgb()` or `hsl()` anywhere else.
  `ui/theme.ts` mirrors `--bg` for `<meta name="theme-color">`.
- A dynamic value reaches CSS through a custom property on the element
  (`style="--team: ..."`); `style=` sets nothing else, and views never use it.
- Views (`client/`) hold behaviour and data mapping, build props, call components, and use only
  `div`, `span`, `section`, `ul` and `li` themselves. The track map and tooltip keep their CSS
  in `client/dashboard/map.css` and `client/shared/tip.css`.
- `test/ui/guards.test.ts` enforces all of this and fails the build.
