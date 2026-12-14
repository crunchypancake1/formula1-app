import type { Sql } from "@f1/db";
import type { FastestLap, LapPositionRow } from "./types";

export async function lapPositions(sql: Sql, sessionUid: string): Promise<LapPositionRow[]> {
  const rows = await sql<{ lap_number: number; positions: number[] }[]>`
    SELECT lap_number, positions FROM telemetry.lap_positions
     WHERE session_uid = ${sessionUid} AND lap_number >= 1 ORDER BY lap_number`;
  return rows.map((r) => ({ lap: r.lap_number, order: r.positions.filter((id) => id > 0) }));
}

/** Lap times in ms per user; index 0 is lap 1 and a missing lap is null. */
export async function laps(sql: Sql, sessionUid: string): Promise<Record<number, (number | null)[]>> {
  const rows = await sql<{ user_id: number; lap_number: number; lap_time_ms: number | null }[]>`
    SELECT user_id, lap_number, lap_time_ms FROM telemetry.laps
     WHERE session_uid = ${sessionUid} ORDER BY user_id, lap_number`;
  const out: Record<number, (number | null)[]> = {};
  for (const r of rows) {
    const arr = (out[r.user_id] ??= []);
    while (arr.length < r.lap_number - 1) arr.push(null);
    arr[r.lap_number - 1] = r.lap_time_ms;
  }
  return out;
}

/** The quickest valid stored lap; the game's fastest-lap events are not always all captured, so one only wins if it is quicker. */
export async function fastest(sql: Sql, sessionUid: string): Promise<FastestLap | null> {
  const [best] = await sql<{ user_id: number; lap_number: number; lap_time_ms: number }[]>`
    SELECT user_id, lap_number, lap_time_ms FROM telemetry.laps
     WHERE session_uid = ${sessionUid} AND is_valid AND lap_time_ms IS NOT NULL
     ORDER BY lap_time_ms ASC LIMIT 1`;
  const stored: FastestLap | null = best ? { userId: best.user_id, lapMs: best.lap_time_ms, lap: best.lap_number } : null;

  const [event] = await sql<{ user_id: number; lap_time: number }[]>`
    SELECT user_id, lap_time FROM telemetry.events_fastest_laps
     WHERE session_uid = ${sessionUid} ORDER BY lap_time ASC LIMIT 1`;
  if (!event) return stored;
  const ms = Math.round(event.lap_time * 1000);
  if (stored && stored.lapMs <= ms) return stored;
  const [lap] = await sql<{ lap_number: number }[]>`
    SELECT lap_number FROM telemetry.laps
     WHERE session_uid = ${sessionUid} AND user_id = ${event.user_id}
       AND lap_time_ms BETWEEN ${ms - 2} AND ${ms + 2}
     ORDER BY lap_number LIMIT 1`;
  return { userId: event.user_id, lapMs: ms, lap: lap?.lap_number ?? null };
}
