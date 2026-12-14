import { enumFromCode, RESULT_STATUS_CODES, type ResultStatus } from "./enums";
import type {
  ClassifiedDriver,
  QualifyingClassificationRow,
  RaceClassificationRow,
  SessionRow,
} from "./schema";
import type { Sql } from "./connection";

export type RaceResult = ClassifiedDriver<RaceClassificationRow>;
export type QualifyingResult = ClassifiedDriver<QualifyingClassificationRow>;

/** Pure over its query function so it can be tested without a database. */
export async function readRaceClassification(
  query: () => Promise<RaceResult[]>
): Promise<RaceResult[]> {
  return query();
}

export async function readQualifyingClassification(
  query: () => Promise<QualifyingResult[]>
): Promise<QualifyingResult[]> {
  return query();
}

export function raceClassification(sql: Sql, sessionUid: string) {
  return readRaceClassification(
    () => sql<RaceResult[]>`
      SELECT rc.*, u.driver_name, u.discord_id
        FROM telemetry.race_classification rc
        JOIN identity.users u ON u.id = rc.user_id
       WHERE rc.session_uid = ${sessionUid}
       ORDER BY rc.position
    `
  );
}

export function qualifyingClassification(sql: Sql, sessionUid: string) {
  return readQualifyingClassification(
    () => sql<QualifyingResult[]>`
      SELECT qc.*, u.driver_name, u.discord_id
        FROM telemetry.qualifying_classification qc
        JOIN identity.users u ON u.id = qc.user_id
       WHERE qc.session_uid = ${sessionUid}
       ORDER BY qc.position
    `
  );
}

/**
 * A driver's standing reconstructed from their last recorded frame, for a
 * session that ended (or was abandoned) before the game sent its final
 * classification.
 */
export interface ProvisionalResult {
  user_id: number;
  driver_name: string;
  discord_id: string | null;
  position: number | null;
  num_laps: number;
  result_status: ResultStatus | null;
  best_lap_time_ms: number | null;
  gap_to_leader_ms: number | null;
}

interface ProvisionalRow extends Omit<ProvisionalResult, "result_status"> {
  result_status: number | null;
}

export async function readProvisionalResults(
  query: () => Promise<ProvisionalRow[]>
): Promise<ProvisionalResult[]> {
  const rows = await query();
  return rows.map((r) => ({ ...r, result_status: enumFromCode(RESULT_STATUS_CODES, r.result_status) }));
}

/** Last frame per rostered driver, bounded by the session anchor so only this session's chunks are read. */
export function provisionalResults(sql: Sql, session: Pick<SessionRow, "session_uid" | "session_start_utc">) {
  return readProvisionalResults(
    () => sql<ProvisionalRow[]>`
      SELECT e.user_id, u.driver_name, u.discord_id,
             f.position, f.result_status, f.gap_to_leader_ms,
             (SELECT count(*)::int FROM telemetry.laps l
               WHERE l.session_uid = e.session_uid AND l.user_id = e.user_id) AS num_laps,
             (SELECT min(l.lap_time_ms) FROM telemetry.laps l
               WHERE l.session_uid = e.session_uid AND l.user_id = e.user_id AND l.is_valid) AS best_lap_time_ms
        FROM telemetry.entries e
        JOIN identity.users u ON u.id = e.user_id
        JOIN LATERAL (
          SELECT cf.position, cf.result_status, cf.gap_to_leader_ms
            FROM telemetry.car_frame cf
           WHERE cf.session_uid = e.session_uid
             AND cf.user_id = e.user_id
             AND cf.timestamp >= ${session.session_start_utc}
           ORDER BY cf.overall_frame_identifier DESC
           LIMIT 1
        ) f ON true
       WHERE e.session_uid = ${session.session_uid}
       ORDER BY f.position NULLS LAST, e.user_id
    `
  );
}
