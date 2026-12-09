import type { Sql } from "@f1/db";

/** A row of the /news index. */
export interface ArticleSummary {
  slug: string;
  headline: string;
  standfirst: string;
  track: string;
  published_at: Date;
}

export interface ResultRow {
  position: number;
  driver: string;
  team: string | null;
  detail: string;
  points: number | null;
}

export interface SessionResults {
  session: string;
  rows: ResultRow[];
}

export interface StandingRow {
  position: number;
  driver: string;
  points: number;
  change: number;
}

/** One article page. `results` and `standings` are the snapshots the press Worker stored. */
export interface Article extends ArticleSummary {
  body: string;
  results: SessionResults[];
  standings: StandingRow[];
  updated_at: Date;
}

/** Pure over its query function so it can be tested without a database. */
export async function readArticles(query: () => Promise<ArticleSummary[]>): Promise<ArticleSummary[]> {
  return query();
}

export async function readArticle(query: () => Promise<Article[]>): Promise<Article | null> {
  const rows = await query();
  return rows.length > 0 ? rows[0] : null;
}

export function latestArticles(sql: Sql, limit = 40) {
  return readArticles(
    () => sql<ArticleSummary[]>`
      SELECT slug, headline, standfirst, track, published_at
        FROM press.articles
       WHERE status = 'published'
       ORDER BY published_at DESC
       LIMIT ${limit}
    `
  );
}

export function articleBySlug(sql: Sql, slug: string) {
  return readArticle(
    () => sql<Article[]>`
      SELECT slug, headline, standfirst, track, body, results, standings, published_at, updated_at
        FROM press.articles
       WHERE slug = ${slug} AND status = 'published'
    `
  );
}
