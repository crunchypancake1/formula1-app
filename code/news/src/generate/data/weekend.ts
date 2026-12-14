import type { Sql } from "@f1/db";
import type { SessionGrid, SprintRow } from "./types";

/** The qualifying session of the same weekend; the latest segment wins when several exist. */
export async function quali(sql: Sql, weekendLink: string, startedAt: string): Promise<SessionGrid | null> {
  const [s] = await sql<{ session_uid: string; session_type: string }[]>`
    SELECT session_uid, session_type FROM telemetry.sessions
     WHERE weekend_link = ${weekendLink}
       AND session_type IN ('QUALIFYING_1', 'QUALIFYING_2', 'QUALIFYING_3', 'SHORT_QUALIFYING', 'ONE_SHOT_QUALIFYING')
       AND session_start_utc <= ${startedAt}::timestamptz
     ORDER BY session_start_utc DESC LIMIT 1`;
  if (!s) return null;
  const rows = await sql<{ user_id: number; position: number; best_lap_time_ms: number | null }[]>`
    SELECT user_id, position, best_lap_time_ms FROM telemetry.qualifying_classification
     WHERE session_uid = ${s.session_uid} ORDER BY position`;
  if (rows.length === 0) return null;
  return {
    sessionType: s.session_type,
    rows: rows.map((r) => ({ userId: r.user_id, position: r.position, bestLapMs: r.best_lap_time_ms })),
  };
}

export async function sprint(sql: Sql, weekendLink: string): Promise<SprintRow[] | null> {
  const [s] = await sql<{ session_uid: string }[]>`
    SELECT session_uid FROM telemetry.sessions
     WHERE weekend_link = ${weekendLink} AND session_type = 'SPRINT_RACE'
     ORDER BY session_start_utc DESC LIMIT 1`;
  if (!s) return null;
  const rows = await sql<{ user_id: number; position: number; grid_position: number; result_status: string }[]>`
    SELECT user_id, position, grid_position, result_status FROM telemetry.race_classification
     WHERE session_uid = ${s.session_uid} ORDER BY position`;
  if (rows.length === 0) return null;
  return rows.map((r) => ({ userId: r.user_id, position: r.position, grid: r.grid_position, status: r.result_status }));
}
