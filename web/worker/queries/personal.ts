import type { CarDamageRow, Sql, TyreSetRow } from "@f1/db";

/**
 * The viewer's newest per-lap tyre-set snapshot. Empty when Your Telemetry is
 * Restricted or no snapshot has arrived yet — callers distinguish those with
 * `telemetry.entries.telemetry_public`, not by guessing from the empty array.
 */
export async function availableTyreSets(
  sql: Sql,
  sessionUid: string,
  userId: number
): Promise<TyreSetRow[]> {
  return sql<TyreSetRow[]>`
    WITH newest AS (
      SELECT MAX(lap_number) AS lap_number
        FROM telemetry.tyre_sets
       WHERE session_uid = ${sessionUid} AND user_id = ${userId}
    )
    SELECT ts.lap_number, ts.set_index, ts.actual_compound, ts.visual_compound,
           ts.wear, ts.life_span, ts.usable_life, ts.lap_delta_time_ms, ts.fitted
      FROM telemetry.tyre_sets ts, newest
     WHERE ts.session_uid = ${sessionUid}
       AND ts.user_id = ${userId}
       AND ts.lap_number = newest.lap_number
     ORDER BY ts.set_index
  `;
}

/** Pure over its query function so it can be tested without a database. */
export async function readPersonalDamage(
  query: () => Promise<CarDamageRow[]>
): Promise<CarDamageRow | null> {
  const rows = await query();
  return rows.length > 0 ? rows[0] : null;
}

/**
 * The viewer's latest telemetry.car_frame_damage row — absent entirely
 * (not a row of nulls) when Your Telemetry is Restricted.
 */
export function personalDamage(sql: Sql, sessionUid: string, startUtc: Date, userId: number) {
  return readPersonalDamage(
    () => sql<CarDamageRow[]>`
      SELECT tyres_wear_rl, tyres_wear_rr, tyres_wear_fl, tyres_wear_fr
        FROM telemetry.car_frame_damage
       WHERE session_uid = ${sessionUid} AND timestamp >= ${startUtc} AND user_id = ${userId}
       ORDER BY overall_frame_identifier DESC
       LIMIT 1
    `
  );
}

