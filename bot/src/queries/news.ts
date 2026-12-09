import type { Sql } from "@f1/db";

export interface UnannouncedArticle {
  id: number;
  slug: string;
  headline: string;
  standfirst: string | null;
  track_name: string;
  race_date: Date;
}

export async function readUnannouncedArticles(
  query: () => Promise<UnannouncedArticle[]>
): Promise<UnannouncedArticle[]> {
  return query();
}

export function unannouncedArticles(sql: Sql) {
  return readUnannouncedArticles(
    () => sql<UnannouncedArticle[]>`
      SELECT a.id, a.slug, a.headline, a.standfirst, t.display_name AS track_name,
             s.session_start_utc AS race_date
        FROM news.articles a
        JOIN telemetry.sessions s ON s.session_uid = a.session_uid
        JOIN telemetry.tracks t ON t.track_id = s.track_id
       WHERE a.status = 'published'
         AND a.announced_at IS NULL
         AND a.published_at > NOW() - INTERVAL '1 day'
       ORDER BY a.published_at
    `
  );
}

export async function markAnnounced(sql: Sql, id: number, messageId: string): Promise<void> {
  await sql`
    UPDATE news.articles SET announced_at = NOW(), discord_message_id = ${messageId} WHERE id = ${id}
  `;
}
