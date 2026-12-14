import {
  ACTUAL_TYRE_COMPOUND_CODES,
  DRIVER_STATUS_CODES,
  enumFromCode,
  PIT_STATUS_CODES,
  RESULT_STATUS_CODES,
  SECTOR_CODES,
  VISUAL_TYRE_COMPOUND_CODES,
  type LiveDriver,
  type LiveDriverRow,
  type SessionRow,
  type Sql,
} from "@f1/db";
import { PREVIOUS_SEGMENT, QUALI_CUTOFFS } from "../../shared/board";

/**
 * Resolve one row's enum codes to member names.
 *
 * car_frame stores the game's raw integers (see packages/db/src/enums.ts), so
 * this is where they become the same `UNKNOWN_<n>`-capable strings every other
 * table returns — an unrecognised code degrades rather than throwing, which is
 * what lets a game patch add a tyre compound without breaking the dashboard.
 *
 * Pure over its input so it can be tested without a database.
 */
export function resolveLiveDriver(row: LiveDriverRow): LiveDriver {
  return {
    ...row,
    sector: enumFromCode(SECTOR_CODES, row.sector),
    pit_status: enumFromCode(PIT_STATUS_CODES, row.pit_status),
    driver_status: enumFromCode(DRIVER_STATUS_CODES, row.driver_status),
    result_status: enumFromCode(RESULT_STATUS_CODES, row.result_status),
    actual_tyre_compound: enumFromCode(
      ACTUAL_TYRE_COMPOUND_CODES,
      row.actual_tyre_compound
    ),
    visual_tyre_compound: enumFromCode(
      VISUAL_TYRE_COMPOUND_CODES,
      row.visual_tyre_compound
    ),
  };
}

/**
 * The session's whole roster, each car joined to its newest frame, personal-best
 * lap and confirmed retirement. A car with no frame (not yet on track, or in the
 * garage since the session began) still has a row, with the frame columns null.
 *
 * The frame lookup is bounded by `session_start_utc` so the hypertable scan only
 * opens this session's chunks, and runs against the
 * (session_uid, user_id, overall_frame_identifier DESC) index one car at a time.
 */
export async function liveDrivers(
  sql: Sql,
  session: Pick<SessionRow, "session_uid" | "session_start_utc">
): Promise<LiveDriver[]> {
  const rows = await sql<LiveDriverRow[]>`
    SELECT e.user_id,
           e.car_index,
           u.driver_name,
           t.name         AS team_name,
           t.display_name AS team_display_name,
           e.race_number,
           f.position,
           f.grid_position,
           f.current_lap_num,
           f.sector,
           f.lap_distance,
           f.total_distance,
           f.last_lap_time_ms,
           f.current_lap_time_ms,
           f.sector1_time_ms,
           f.sector2_time_ms,
           f.gap_to_leader_ms,
           f.gap_to_car_ahead_ms,
           f.pit_status,
           f.driver_status,
           f.result_status,
           f.current_lap_invalid,
           f.actual_tyre_compound,
           f.visual_tyre_compound,
           f.tyres_age_laps,
           f.num_pit_stops,
           f.penalties_seconds,
           f.total_warnings,
           f.speed,
           f.overtake_active,
           f.timestamp    AS frame_at,
           best.best_lap_time_ms,
           ret.reason     AS retirement_reason
      FROM telemetry.entries e
      JOIN identity.users u  ON u.id = e.user_id
      JOIN telemetry.teams t ON t.team_id = e.team_id
      LEFT JOIN LATERAL (
        SELECT cf.*
          FROM telemetry.car_frame cf
         WHERE cf.session_uid = e.session_uid
           AND cf.user_id = e.user_id
           AND cf.timestamp >= ${session.session_start_utc}
         ORDER BY cf.overall_frame_identifier DESC
         LIMIT 1
      ) f ON true
      LEFT JOIN LATERAL (
        SELECT l.lap_time_ms AS best_lap_time_ms
          FROM telemetry.session_bests sb
          JOIN telemetry.laps l
            ON l.session_uid = sb.session_uid
           AND l.user_id = sb.user_id
           AND l.lap_number = sb.best_lap_num
         WHERE sb.session_uid = e.session_uid AND sb.user_id = e.user_id
      ) best ON true
      LEFT JOIN LATERAL (
        SELECT r.reason
          FROM telemetry.events_retirements r
         WHERE r.session_uid = e.session_uid AND r.user_id = e.user_id
         ORDER BY r.overall_frame_identifier DESC
         LIMIT 1
      ) ret ON true
     WHERE e.session_uid = ${session.session_uid}
     ORDER BY e.car_index
  `;

  return rows.map(resolveLiveDriver);
}

export interface SegmentResult {
  user_id: number;
  position: number;
  best_lap_time_ms: number | null;
}

export interface PreviousSegment {
  segment: string;
  cutoff: number;
  results: SegmentResult[];
}

/**
 * The classification of the segment before this one in the same weekend. A
 * restarted segment reuses `weekend_link`, so only the newest run that started
 * before this session counts. Null when the session is not a later segment or
 * the earlier one has no classification yet.
 */
export async function previousSegment(
  sql: Sql,
  session: Pick<SessionRow, "weekend_link" | "session_type" | "session_start_utc">
): Promise<PreviousSegment | null> {
  const segment = PREVIOUS_SEGMENT[session.session_type];
  const cutoff = segment ? QUALI_CUTOFFS[segment] : undefined;
  if (!segment || !cutoff) return null;

  const results = await sql<SegmentResult[]>`
    WITH prev AS (
      SELECT s.session_uid
        FROM telemetry.sessions s
       WHERE s.weekend_link = ${session.weekend_link}
         AND s.session_type = ${segment}
         AND s.session_start_utc < ${session.session_start_utc}
       ORDER BY s.session_start_utc DESC
       LIMIT 1
    )
    SELECT qc.user_id, qc.position, qc.best_lap_time_ms
      FROM telemetry.qualifying_classification qc
      JOIN prev ON prev.session_uid = qc.session_uid
  `;
  return results.length > 0 ? { segment, cutoff, results } : null;
}

/** Drivers below the previous segment's cutoff. */
export function eliminatedFrom(previous: PreviousSegment | null): Set<number> {
  if (!previous) return new Set();
  return new Set(previous.results.filter((r) => r.position > previous.cutoff).map((r) => r.user_id));
}
