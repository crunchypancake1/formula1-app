import type { ArticleRow, Sql } from "@f1/db";

export interface ArticleListItem {
  slug: string;
  headline: string;
  standfirst: string | null;
  published_at: Date;
  track_name: string;
  race_date: Date;
}

export interface ArticleDetail extends ArticleListItem {
  body_md: string;
  session_uid: string;
}

export function publishedArticles(sql: Sql, limit = 30) {
  return sql<ArticleListItem[]>`
    SELECT a.slug, a.headline, a.standfirst, a.published_at,
           t.display_name AS track_name, s.session_start_utc AS race_date
      FROM news.articles a
      JOIN telemetry.sessions s ON s.session_uid = a.session_uid
      JOIN telemetry.tracks t ON t.track_id = s.track_id
     WHERE a.status = 'published'
     ORDER BY a.published_at DESC
     LIMIT ${limit}
  `;
}

export async function articleBySlug(sql: Sql, slug: string): Promise<ArticleDetail | null> {
  const rows = await sql<ArticleDetail[]>`
    SELECT a.slug, a.headline, a.standfirst, a.body_md, a.published_at, a.session_uid,
           t.display_name AS track_name, s.session_start_utc AS race_date
      FROM news.articles a
      JOIN telemetry.sessions s ON s.session_uid = a.session_uid
      JOIN telemetry.tracks t ON t.track_id = s.track_id
     WHERE a.status = 'published' AND a.slug = ${slug}
  `;
  return rows[0] ?? null;
}

export type { ArticleRow };

export interface ArticleResultRow {
  position: number;
  driver_name: string;
  team_name: string;
  grid_position: number;
  result_status: string;
  num_laps: number;
  total_race_time: number | null;
  best_lap_time_ms: number | null;
  penalties_time: number;
  game_points: number | null;
}

/** The result table under an article; it comes from the classification, never from the model. */
export function articleResults(sql: Sql, sessionUid: string) {
  return sql<ArticleResultRow[]>`
    SELECT rc.position, u.driver_name, COALESCE(tm.display_name, '') AS team_name, rc.grid_position,
           rc.result_status, rc.num_laps, rc.total_race_time, rc.best_lap_time_ms,
           rc.penalties_time, rc.game_points
      FROM telemetry.race_classification rc
      JOIN identity.users u ON u.id = rc.user_id
      LEFT JOIN telemetry.entries e ON e.session_uid = rc.session_uid AND e.user_id = rc.user_id
      LEFT JOIN telemetry.teams tm ON tm.team_id = e.team_id
     WHERE rc.session_uid = ${sessionUid}
     ORDER BY rc.position
  `;
}
