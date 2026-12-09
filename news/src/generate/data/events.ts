import type { Sql } from "@f1/db";
import type { CollisionRow, OvertakeRow, PenaltyRow, RetirementRow } from "./types";

/** Maps a session time to a race lap; null when it can't be placed. */
export type LapAt = (sessionTime: number) => number | null;

export async function collisions(sql: Sql, sessionUid: string, lapAt: LapAt): Promise<CollisionRow[]> {
  const rows = await sql<{ user1_id: number; user2_id: number; severity: number | null; session_time: number }[]>`
    SELECT user1_id, user2_id, severity, session_time FROM telemetry.events_collisions
     WHERE session_uid = ${sessionUid} ORDER BY session_time`;
  return rows.map((r) => ({ userId1: r.user1_id, userId2: r.user2_id, severity: r.severity, lap: lapAt(r.session_time) }));
}

export async function penalties(sql: Sql, sessionUid: string): Promise<PenaltyRow[]> {
  const rows = await sql<
    {
      user_id: number;
      other_user_id: number | null;
      penalty_type: string;
      infringement_type: string;
      time_seconds: number | null;
      lap_num: number | null;
      places_gained: number | null;
    }[]
  >`
    SELECT user_id, other_user_id, penalty_type, infringement_type, time_seconds, lap_num, places_gained
      FROM telemetry.events_penalties
     WHERE session_uid = ${sessionUid} AND penalty_type NOT IN ('WARNING', 'PENALTY_REMINDER')
     ORDER BY session_time`;
  return rows.map((r) => ({
    userId: r.user_id,
    otherUserId: r.other_user_id,
    type: r.penalty_type,
    infringement: r.infringement_type,
    seconds: r.time_seconds,
    lap: r.lap_num,
    placesGained: r.places_gained,
  }));
}

export async function retirements(sql: Sql, sessionUid: string, lapAt: LapAt): Promise<RetirementRow[]> {
  const rows = await sql<{ user_id: number; reason: string; session_time: number }[]>`
    SELECT user_id, reason, session_time FROM telemetry.events_retirements
     WHERE session_uid = ${sessionUid} ORDER BY session_time`;
  return rows.map((r) => ({ userId: r.user_id, reason: r.reason, lap: lapAt(r.session_time) }));
}

export async function overtakes(sql: Sql, sessionUid: string, lapAt: LapAt): Promise<OvertakeRow[]> {
  const rows = await sql<{ overtaking_user_id: number; overtaken_user_id: number; session_time: number }[]>`
    SELECT overtaking_user_id, overtaken_user_id, session_time FROM telemetry.events_overtakes
     WHERE session_uid = ${sessionUid} ORDER BY session_time`;
  return rows.map((r) => ({ overtakerId: r.overtaking_user_id, overtakenId: r.overtaken_user_id, lap: lapAt(r.session_time) }));
}
