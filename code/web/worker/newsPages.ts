import { html, raw } from "hono/html";
import { displayEnum, formatLapTime, formatRaceTime } from "../client/shared/format";
import { THEME_COLOR } from "../ui/theme";
import { renderMarkdown } from "./markdown";
import type { ArticleDetail, ArticleListItem, ArticleResultRow } from "./queries/news";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function page(title: string, body: ReturnType<typeof html>) {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${THEME_COLOR}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<title>${title}</title>
<link rel="stylesheet" href="/build/styles.css">
</head>
<body class="news">
<nav class="news-nav"><a href="/">← Live</a><a href="/news">News</a></nav>
${body}
</body>
</html>`;
}

export function renderNewsIndex(articles: readonly ArticleListItem[]) {
  const items = articles.map(
    (a) => html`<li class="news-card">
  <a href="/news/${a.slug}">
    <div class="news-meta">${a.track_name} · ${DATE.format(a.race_date)}</div>
    <h2>${a.headline}</h2>
    <p>${a.standfirst ?? ""}</p>
  </a>
</li>`
  );
  const list = articles.length > 0 ? html`<ul class="news-list">${items}</ul>` : html`<p class="muted">No race reports yet.</p>`;
  return page("Race reports", html`<main class="news-main"><h1 class="news-title">Race reports</h1>${list}</main>`);
}

function resultTime(r: ArticleResultRow, leader: ArticleResultRow | undefined): string {
  if (r.result_status !== "FINISHED") return displayEnum(r.result_status);
  if (r === leader) return formatRaceTime(r.total_race_time);
  if (leader && r.num_laps < leader.num_laps) return `+${leader.num_laps - r.num_laps} lap${leader.num_laps - r.num_laps === 1 ? "" : "s"}`;
  if (leader?.total_race_time != null && r.total_race_time != null) return `+${(r.total_race_time - leader.total_race_time).toFixed(3)}s`;
  return "—";
}

function resultsTable(rows: readonly ArticleResultRow[]) {
  const leader = rows[0];
  const body = rows.map(
    (r) => html`<tr>
  <td class="num">${r.position}</td>
  <td>${r.driver_name}<span class="muted"> ${r.team_name}</span></td>
  <td class="num">${r.grid_position === 0 ? "—" : r.grid_position}</td>
  <td class="num">${resultTime(r, leader)}</td>
  <td class="num">${formatLapTime(r.best_lap_time_ms)}</td>
  <td class="num">${r.game_points ?? "—"}</td>
</tr>`
  );
  return html`<section class="news-result">
  <h2>Result</h2>
  <table>
    <thead><tr><th>Pos</th><th>Driver</th><th>Grid</th><th>Time / gap</th><th>Best lap</th><th>Pts</th></tr></thead>
    <tbody>${body}</tbody>
  </table>
</section>`;
}

export function renderArticle(article: ArticleDetail, results: readonly ArticleResultRow[]) {
  return page(
    article.headline,
    html`<main class="news-main">
<article class="news-article">
  <div class="news-meta">${article.track_name} · ${DATE.format(article.race_date)}</div>
  <h1>${article.headline}</h1>
  <p class="news-standfirst">${article.standfirst ?? ""}</p>
  <div class="news-body">${raw(renderMarkdown(article.body_md))}</div>
</article>
${results.length > 0 ? resultsTable(results) : ""}
</main>`
  );
}

export function renderNotFound() {
  return page("Not found", html`<main class="news-main"><h1 class="news-title">Not found</h1><p class="muted">There is no such race report.</p></main>`);
}
