import type { Sql } from "@f1/db";
import type { Draft } from "./checker";
import type { WeekendFacts } from "./types";

export type ArticleStatus = "draft" | "published" | "needs_review";

export interface SavedArticle {
  id: number;
  slug: string;
  status: ArticleStatus;
  discord_message_id: string | null;
}

export async function hasArticle(sql: Sql, weekendLink: string): Promise<boolean> {
  const rows = await sql`SELECT 1 FROM press.articles WHERE weekend_link = ${weekendLink}`;
  return rows.length > 0;
}

/** One article per weekend: saving again replaces the text and keeps the Discord message id. */
export async function saveArticle(
  sql: Sql,
  weekend: WeekendFacts,
  draft: Draft,
  status: ArticleStatus,
  model: string,
  problems: string[]
): Promise<SavedArticle> {
  const rows = await sql<SavedArticle[]>`
    INSERT INTO press.articles (weekend_link, slug, season_link, track, headline, standfirst, body, results, standings,
                                status, model, problems, published_at)
    VALUES (${weekend.weekendLink}, ${weekend.slug}, ${weekend.seasonLink}, ${weekend.track}, ${draft.headline},
            ${draft.standfirst}, ${draft.body}, ${sql.json(weekend.results as never)}, ${sql.json(weekend.standings as never)},
            ${status}, ${model}, ${problems.length > 0 ? sql.json(problems) : null},
            ${status === "published" ? sql`NOW()` : null})
    ON CONFLICT (weekend_link) DO UPDATE SET
      headline = EXCLUDED.headline, standfirst = EXCLUDED.standfirst, body = EXCLUDED.body,
      results = EXCLUDED.results, standings = EXCLUDED.standings, status = EXCLUDED.status,
      model = EXCLUDED.model, problems = EXCLUDED.problems, updated_at = NOW(),
      published_at = CASE WHEN EXCLUDED.status = 'published' THEN COALESCE(press.articles.published_at, NOW()) ELSE NULL END
    RETURNING id, slug, status, discord_message_id
  `;
  return rows[0];
}

export async function rememberMessage(sql: Sql, id: number, messageId: string): Promise<void> {
  await sql`UPDATE press.articles SET discord_message_id = ${messageId} WHERE id = ${id}`;
}
