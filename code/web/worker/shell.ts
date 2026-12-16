import { THEME_COLOR } from "../ui/theme";

/** The static HTML a page loads before its bundle takes over. */
export function renderShell(opts: { title: string; script: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${THEME_COLOR}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/images/logo.png">
<title>${opts.title}</title>
<link rel="stylesheet" href="/build/styles.css">
</head>
<body>
<div id="app"></div>
<script type="module" src="/build/${opts.script}.js"></script>
</body>
</html>`;
}
