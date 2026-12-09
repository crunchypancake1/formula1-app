import type { Sql } from "@f1/db";
import type { HistoryRow, SeasonRow } from "./types";

/** Earlier league races for the drivers in this one. */
export async function history(sql: Sql, sessionUid: string, startedAt: string): Promise<HistoryRow[]> {
  const rows = await sql<
    {
      user_id: number;
      session_uid: string;
      started: string;
      track_id: number;
      position: number;
      grid_position: number;
      result_status: string;
      game_points: number | null;
    }[]
  >`
    SELECT rc.user_id, s.session_uid, s.session_start_utc::text AS started, s.track_id,
           rc.position, rc.grid_position, rc.result_status, rc.game_points
      FROM telemetry.race_classification rc
      JOIN telemetry.sessions s ON s.session_uid = rc.session_uid
     WHERE s.session_type IN ('RACE', 'RACE_2', 'RACE_3')
       AND s.network_game IS TRUE
       AND s.session_start_utc < ${startedAt}::timestamptz
       AND rc.user_id IN (SELECT user_id FROM telemetry.race_classification WHERE session_uid = ${sessionUid})
     ORDER BY s.session_start_utc`;
  return rows.map((r) => ({
    userId: r.user_id,
    sessionUid: r.session_uid,
    startedAt: r.started,
    trackId: r.track_id,
    position: r.position,
    grid: r.grid_position,
    status: r.result_status,
    points: r.game_points,
  }));
}

/**
 * Standings before and after this race from the game's own points, only when the season
 * link ties at least two races together and every one of them carries points.
 */
export async function season(
  sql: Sql,
  sessionUid: string,
  seasonLink: string | null,
  startedAt: string,
): Promise<SeasonRow[] | null> {
  if (!seasonLink) return null;
  const rows = await sql<{ user_id: number; session_uid: string; game_points: number | null }[]>`
    SELECT rc.user_id, s.session_uid, rc.game_points
      FROM telemetry.race_classification rc
      JOIN telemetry.sessions s ON s.session_uid = rc.session_uid
     WHERE s.season_link = ${seasonLink}
       AND s.session_type IN ('RACE', 'RACE_2', 'RACE_3')
       AND s.session_start_utc <= ${startedAt}::timestamptz`;
  const races = new Set(rows.map((r) => r.session_uid));
  if (races.size < 2 || rows.some((r) => r.game_points === null)) return null;

  const totals = new Map<number, { before: number; after: number }>();
  for (const r of rows) {
    const t = totals.get(r.user_id) ?? { before: 0, after: 0 };
    t.after += r.game_points ?? 0;
    if (r.session_uid !== sessionUid) t.before += r.game_points ?? 0;
    totals.set(r.user_id, t);
  }
  return [...totals].map(([userId, t]) => ({ userId, ...t }));
}
