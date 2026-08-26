import {
  PIT_STATUS_CODES,
  RESULT_STATUS_CODES,
  enumFromCode,
  type PositionRow,
  type Sql,
} from "@f1/db";

export interface Position {
  user_id: number;
  lap_distance: number | null;
  speed: number | null;
  position: number | null;
  current_lap_num: number | null;
  pit_status: string | null;
  result_status: string | null;
}

/** Resolve one row's enum codes to member names. Pure — testable without a database. */
export function resolvePosition(row: PositionRow): Position {
  return {
    ...row,
    pit_status: enumFromCode(PIT_STATUS_CODES, row.pit_status),
    result_status: enumFromCode(RESULT_STATUS_CODES, row.result_status),
  };
}

/**
 * The minimal per-car movement payload the 1s position poll needs — no joins
 * to identity/roster, no timeline read. Bounded to the last 2 minutes so the
 * hypertable scan cannot open the session's whole chunk history on every poll.
 */
export async function livePositions(
  sql: Sql,
  sessionUid: string
): Promise<Position[]> {
  const rows = await sql<PositionRow[]>`
    SELECT DISTINCT ON (user_id)
           user_id, lap_distance, speed, position, current_lap_num,
           pit_status, result_status
      FROM telemetry.car_frame
     WHERE session_uid = ${sessionUid}
       AND timestamp >= NOW() - INTERVAL '2 minutes'
     ORDER BY user_id, overall_frame_identifier DESC
  `;

  return rows.map(resolvePosition);
}
