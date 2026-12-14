import type { Sql } from "@f1/db";
import type { Driver, ResultRow } from "./types";

interface ResultSql {
  user_id: number;
  position: number;
  grid_position: number;
  num_laps: number;
  num_pit_stops: number;
  result_status: string;
  result_reason: string | null;
  best_lap_time_ms: number | null;
  game_points: number | null;
  total_race_time: number | null;
  penalties_time: number;
  num_penalties: number;
  tyre_stints_visual: number[];
  tyre_stints_end_laps: number[];
}

export async function result(sql: Sql, sessionUid: string): Promise<ResultRow[]> {
  const rows = await sql<ResultSql[]>`
    SELECT user_id, position, grid_position, num_laps, num_pit_stops, result_status, result_reason,
           best_lap_time_ms, game_points, total_race_time, penalties_time, num_penalties,
           tyre_stints_visual, tyre_stints_end_laps
      FROM telemetry.race_classification
     WHERE session_uid = ${sessionUid}
     ORDER BY position`;
  return rows.map((r) => ({
    userId: r.user_id,
    position: r.position,
    grid: r.grid_position,
    numLaps: r.num_laps,
    stops: r.num_pit_stops,
    status: r.result_status,
    reason: r.result_reason,
    bestLapMs: r.best_lap_time_ms,
    points: r.game_points,
    totalTime: r.total_race_time,
    penaltySec: r.penalties_time,
    numPenalties: r.num_penalties,
    stintCompounds: r.tyre_stints_visual ?? [],
    stintEnds: r.tyre_stints_end_laps ?? [],
  }));
}

interface DriverSql {
  user_id: number;
  driver_name: string;
  team_id: number;
  team: string;
  race_number: number;
  telemetry_public: boolean;
}

export async function drivers(sql: Sql, sessionUid: string): Promise<Record<number, Driver>> {
  const rows = await sql<DriverSql[]>`
    SELECT e.user_id, u.driver_name, e.team_id, t.display_name AS team, e.race_number, e.telemetry_public
      FROM telemetry.entries e
      JOIN identity.users u ON u.id = e.user_id
      JOIN telemetry.teams t ON t.team_id = e.team_id
     WHERE e.session_uid = ${sessionUid}`;
  const out: Record<number, Driver> = {};
  for (const r of rows) {
    out[r.user_id] = {
      userId: r.user_id,
      name: r.driver_name,
      anonymous: /^Player \d+$/.test(r.driver_name),
      teamId: r.team_id,
      team: r.team,
      raceNumber: r.race_number,
      telemetryPublic: r.telemetry_public,
    };
  }
  return out;
}
