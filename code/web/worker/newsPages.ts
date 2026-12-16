import { displayEnum, formatLapTime, formatRaceTime } from "../client/shared/format";
import { mutedText, newsArticle, newsCard, newsList, newsPage, newsResultTable, type NewsResultRow } from "../ui/components";
import { renderMarkdown } from "./markdown";
import type { ArticleDetail, ArticleListItem, ArticleResultRow } from "./queries/news";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function kicker(article: Pick<ArticleListItem, "track_name" | "race_date">): string {
  return `${article.track_name} · ${DATE.format(article.race_date)}`;
}

export function renderNewsIndex(articles: readonly ArticleListItem[]): string {
  const cards = articles.map((a) => newsCard({ slug: a.slug, meta: kicker(a), headline: a.headline, standfirst: a.standfirst }));
  return newsPage({ title: "Race reports", heading: "Race reports", body: newsList({ cards }) });
}

function resultTime(r: ArticleResultRow, leader: ArticleResultRow | undefined): string {
  if (r.result_status !== "FINISHED") return displayEnum(r.result_status);
  if (r === leader) return formatRaceTime(r.total_race_time);
  if (leader && r.num_laps < leader.num_laps) return `+${leader.num_laps - r.num_laps} lap${leader.num_laps - r.num_laps === 1 ? "" : "s"}`;
  if (leader?.total_race_time != null && r.total_race_time != null) return `+${(r.total_race_time - leader.total_race_time).toFixed(3)}s`;
  return "—";
}

function resultRows(rows: readonly ArticleResultRow[]): NewsResultRow[] {
  const leader = rows[0];
  return rows.map((r) => ({
    position: String(r.position),
    driver: r.driver_name,
    team: r.team_name,
    grid: r.grid_position === 0 ? "—" : String(r.grid_position),
    time: resultTime(r, leader),
    bestLap: formatLapTime(r.best_lap_time_ms),
    points: String(r.game_points ?? "—"),
  }));
}

export function renderArticle(article: ArticleDetail, results: readonly ArticleResultRow[]): string {
  const body =
    newsArticle({ meta: kicker(article), headline: article.headline, standfirst: article.standfirst, bodyHtml: renderMarkdown(article.body_md) }) +
    (results.length > 0 ? newsResultTable({ rows: resultRows(results) }) : "");
  return newsPage({ title: article.headline, body });
}

export function renderNotFound(): string {
  return newsPage({ title: "Not found", heading: "Not found", body: mutedText({ text: "There is no such race report." }) });
}
