import type { Sql } from "@f1/db";

/** Main races that finished at least 3 minutes ago, are under 24 h old and have no article row yet. */
export async function racesReady(sql: Sql): Promise<string[]> {
  const rows = await sql<{ session_uid: string }[]>`
    SELECT s.session_uid
      FROM telemetry.sessions s
      JOIN telemetry.events_race_control e
        ON e.session_uid = s.session_uid AND e.event_code = 'SEND'
     WHERE s.session_type IN ('RACE', 'RACE_2', 'RACE_3')
       AND s.network_game IS TRUE
       AND e.created_at < NOW() - INTERVAL '3 minutes'
       AND e.created_at > NOW() - INTERVAL '24 hours'
       AND EXISTS (SELECT 1 FROM telemetry.race_classification rc WHERE rc.session_uid = s.session_uid)
       AND NOT EXISTS (SELECT 1 FROM news.articles a WHERE a.session_uid = s.session_uid)
       AND s.session_start_utc > NOW() - INTERVAL '2 days'
  `;
  return rows.map((r) => r.session_uid);
}

export function slugify(trackName: string): string {
  return trackName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** `YYYY-MM-DD-<track>` from the race's UTC start date; collisions get `-2`, `-3`, … */
export async function uniqueSlug(sql: Sql, sessionUid: string): Promise<string> {
  const [row] = await sql<{ day: string; name: string }[]>`
    SELECT to_char(s.session_start_utc AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, t.name
      FROM telemetry.sessions s
      JOIN telemetry.tracks t ON t.track_id = s.track_id
     WHERE s.session_uid = ${sessionUid}
  `;
  if (!row) throw new Error(`session ${sessionUid} not found`);
  const base = `${row.day}-${slugify(row.name)}`;

  const taken = await sql<{ slug: string }[]>`
    SELECT slug FROM news.articles
     WHERE session_uid <> ${sessionUid} AND (slug = ${base} OR slug LIKE ${base + "-%"})
  `;
  const used = new Set(taken.map((r) => r.slug));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Inserts the 'generating' row; the UNIQUE session_uid makes this the dedupe. Null when a row already exists. */
export async function claimArticle(sql: Sql, sessionUid: string): Promise<number | null> {
  const slug = await uniqueSlug(sql, sessionUid);
  const rows = await sql<{ id: number }[]>`
    INSERT INTO news.articles (session_uid, slug) VALUES (${sessionUid}, ${slug})
    ON CONFLICT (session_uid) DO NOTHING
    RETURNING id
  `;
  return rows[0]?.id ?? null;
}

export async function markFailed(sql: Sql, sessionUid: string, error: string): Promise<void> {
  await sql`
    INSERT INTO news.articles (session_uid, slug, status, error)
    VALUES (${sessionUid}, ${await uniqueSlug(sql, sessionUid)}, 'failed', ${error})
    ON CONFLICT (session_uid) DO UPDATE SET status = 'failed', error = EXCLUDED.error
  `;
}

export interface SaveInput {
  headline: string;
  standfirst: string;
  bodyMarkdown: string;
  driversMentioned: number[];
  model: string;
  usage: { calls: number; inputTokens: number; outputTokens: number };
}

/** Upserts by session_uid, so a manual rerun with no row yet works and a rerun leaves `announced_at` alone. */
export async function saveArticle(sql: Sql, sessionUid: string, a: SaveInput): Promise<void> {
  const slug = await uniqueSlug(sql, sessionUid);
  await sql`
    INSERT INTO news.articles
      (session_uid, slug, status, headline, standfirst, body_md, drivers_mentioned, model, usage, error, published_at)
    VALUES
      (${sessionUid}, ${slug}, 'published', ${a.headline}, ${a.standfirst}, ${a.bodyMarkdown},
       ${`{${a.driversMentioned.join(",")}}`}::int4[], ${a.model}, ${sql.json(a.usage)}, NULL, NOW())
    ON CONFLICT (session_uid) DO UPDATE SET
      status = 'published', headline = EXCLUDED.headline, standfirst = EXCLUDED.standfirst,
      body_md = EXCLUDED.body_md, drivers_mentioned = EXCLUDED.drivers_mentioned,
      model = EXCLUDED.model, usage = EXCLUDED.usage, error = NULL, published_at = NOW()
  `;
}
