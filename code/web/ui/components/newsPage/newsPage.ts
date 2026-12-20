import { escapeHtml } from "../../escape";
import { THEME_COLOR } from "../../theme";

export interface NewsPageProps {
  title: string;
  heading?: string;
  body: string;
}

export function newsPage({ title, heading, body }: NewsPageProps): string {
  const headline = heading === undefined ? "" : `<h1 class="news-page__title">${escapeHtml(heading)}</h1>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${THEME_COLOR}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="/build/styles.css">
</head>
<body class="news-page">
<nav class="news-page__nav"><a href="/">← Live</a><a href="/news">News</a></nav>
<main class="news-page__main">${headline}${body}</main>
</body>
</html>`;
}
