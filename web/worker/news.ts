import type { Article, ArticleSummary, SessionResults, StandingRow } from "./queries/news";

/**
 * Server-rendered pages for the race reports (`/news`). They need no client
 * bundle: an article is static once published, so the page is the whole
 * response, styled by the same stylesheet as the dashboard.
 */

/** Articles carry no scripts and no inline styles; everything stored is escaped. */
export const NEWS_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'none'; base-uri 'none'";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isSlug(value: string): boolean {
  return SLUG.test(value);
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(value: Date): string {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Copenhagen" });
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a0a0d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/images/logo.png">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="/build/styles.css">
</head>
<body>
<main class="news">
<nav class="news-nav"><a href="/">Live timing</a><a href="/news">Race reports</a></nav>
${body}
</main>
</body>
</html>`;
}

export function renderNewsIndex(articles: ArticleSummary[]): string {
  const items = articles.length
    ? articles
        .map(
          (a) => `<li class="news-item">
<a href="/news/${escapeHtml(a.slug)}">
<div><p class="news-kicker">${escapeHtml(a.track)} · ${escapeHtml(formatDate(a.published_at))}</p>
<h2>${escapeHtml(a.headline)}</h2>
<p>${escapeHtml(a.standfirst)}</p></div>
</a>
</li>`
        )
        .join("\n")
    : `<li class="news-empty">No race reports yet. The first one appears after the next league race.</li>`;
  return page("Race reports", `<h1>Race reports</h1>\n<ul class="news-list">\n${items}\n</ul>`);
}

/** Paragraphs are separated by a blank line; a line starting with "## " is a subheading. */
export function renderBody(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => (block.startsWith("## ") ? `<h2>${escapeHtml(block.slice(3))}</h2>` : `<p>${escapeHtml(block)}</p>`))
    .join("\n");
}

function renderResults(results: SessionResults[]): string {
  return results
    .map(
      (s) => `<h3>${escapeHtml(s.session)}</h3>
<table>
<thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th>Result</th><th>Pts</th></tr></thead>
<tbody>
${s.rows
  .map(
    (r) =>
      `<tr><td>${r.position}</td><td>${escapeHtml(r.driver)}</td><td>${escapeHtml(r.team ?? "")}</td><td>${escapeHtml(r.detail)}</td><td>${r.points ?? ""}</td></tr>`
  )
  .join("\n")}
</tbody>
</table>`
    )
    .join("\n");
}

function changeLabel(change: number): string {
  if (change > 0) return `▲${change}`;
  if (change < 0) return `▼${-change}`;
  return "–";
}

function renderStandings(standings: StandingRow[]): string {
  if (standings.length === 0) return "";
  return `<h3>Championship</h3>
<table>
<thead><tr><th>Pos</th><th>Driver</th><th>Pts</th><th></th></tr></thead>
<tbody>
${standings
  .map((r) => `<tr><td>${r.position}</td><td>${escapeHtml(r.driver)}</td><td>${r.points}</td><td>${changeLabel(r.change)}</td></tr>`)
  .join("\n")}
</tbody>
</table>`;
}

export function renderArticle(article: Article): string {
  const updated =
    new Date(article.updated_at).getTime() - new Date(article.published_at).getTime() > 60_000
      ? ` · updated ${formatDate(article.updated_at)}`
      : "";
  return page(
    article.headline,
    `<article class="article">
<p class="news-kicker">${escapeHtml(article.track)}</p>
<h1>${escapeHtml(article.headline)}</h1>
<p class="article-standfirst">${escapeHtml(article.standfirst)}</p>
<p class="article-meta">${escapeHtml(formatDate(article.published_at))}${updated}</p>
<div class="article-body">
${renderBody(article.body)}
</div>
<section class="article-tables">
${renderResults(article.results)}
${renderStandings(article.standings)}
</section>
</article>`
  );
}

export function renderNotFound(): string {
  return page("Not found", `<h1>Report not found</h1><p><a href="/news">All race reports</a></p>`);
}
