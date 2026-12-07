import {
  PIT_STATUS_CODES,
  RESULT_STATUS_CODES,
  enumFromCode,
  type PositionRow,
  type SessionRow,
  type Sql,
} from "@f1/db";
import { STALE_MS } from "../../shared/board";

export interface Position {
  user_id: number;
  lap_distance: number | null;
  speed: number | null;
  position: number | null;
  current_lap_num: number | null;
  pit_status: string | null;
  result_status: string | null;
  timestamp: Date;
}

/** Resolve one row's enum codes to member names. Pure — testable without a database. */
export function resolvePosition(row: PositionRow): Position {
  return {
    ...row,
    pit_status: enumFromCode(PIT_STATUS_CODES, row.pit_status),
    result_status: enumFromCode(RESULT_STATUS_CODES, row.result_status),
  };
}

/** Cars that have stopped sending frames (garage, retired) leave the map. Pure — testable without a database. */
export function onTrackPositions(rows: PositionRow[]): Position[] {
  const newest = rows.reduce((max, r) => Math.max(max, r.timestamp.getTime()), 0);
  return rows
    .filter((r) => newest - r.timestamp.getTime() <= STALE_MS)
    .map(resolvePosition)
    .filter((p) => p.result_status !== "RETIRED" && p.result_status !== "DID_NOT_FINISH" && p.result_status !== "DISQUALIFIED");
}

/**
 * The minimal per-car movement payload the 1s position poll needs — no joins
 * to identity/roster, no timeline read. Bounded by the session anchor so the
 * hypertable scan only opens this session's chunks.
 */
export async function livePositions(
  sql: Sql,
  session: Pick<SessionRow, "session_uid" | "session_start_utc">
): Promise<Position[]> {
  const rows = await sql<PositionRow[]>`
    SELECT DISTINCT ON (user_id)
           user_id, lap_distance, speed, position, current_lap_num,
           pit_status, result_status, timestamp
      FROM telemetry.car_frame
     WHERE session_uid = ${session.session_uid}
       AND timestamp >= ${session.session_start_utc}
     ORDER BY user_id, overall_frame_identifier DESC
  `;

  return onTrackPositions(rows);
}
