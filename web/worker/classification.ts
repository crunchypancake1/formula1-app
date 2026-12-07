import type { ProvisionalResult, QualifyingResult, RaceResult } from "@f1/db";
import type { BoardRow } from "../shared/board";
import type { Classification } from "../shared/classification";

type Identity = Pick<BoardRow, "driver_name" | "team_name" | "race_number">;

function identity(board: ReadonlyMap<number, Identity>, userId: number, fallbackName: string) {
  const b = board.get(userId);
  return { driver_name: b?.driver_name ?? fallbackName, team_name: b?.team_name ?? "", race_number: b?.race_number ?? null };
}

export function fromRace(rows: readonly RaceResult[], board: ReadonlyMap<number, Identity>): Classification {
  return {
    source: rows.length > 0 && rows.every((r) => r.source === "derived") ? "derived" : "game",
    rows: rows.map((r) => ({
      user_id: r.user_id,
      position: r.position,
      ...identity(board, r.user_id, r.driver_name),
      result_status: r.result_status,
      num_laps: r.num_laps,
      grid_position: r.grid_position,
      num_pit_stops: r.num_pit_stops,
      penalties_seconds: r.penalties_time,
      best_lap_time_ms: r.best_lap_time_ms,
      total_race_time: r.total_race_time,
      gap_to_leader_ms: null,
    })),
  };
}

export function fromQualifying(rows: readonly QualifyingResult[], board: ReadonlyMap<number, Identity>): Classification {
  return {
    source: "game",
    rows: rows.map((r) => ({
      user_id: r.user_id,
      position: r.position,
      ...identity(board, r.user_id, r.driver_name),
      result_status: r.result_status,
      num_laps: r.num_laps,
      grid_position: null,
      num_pit_stops: null,
      penalties_seconds: r.penalties_time,
      best_lap_time_ms: r.best_lap_time_ms,
      total_race_time: null,
      gap_to_leader_ms: null,
    })),
  };
}

export function fromProvisional(rows: readonly ProvisionalResult[], board: ReadonlyMap<number, BoardRow>): Classification {
  return {
    source: "provisional",
    rows: rows.map((r) => {
      const b = board.get(r.user_id);
      return {
        user_id: r.user_id,
        position: r.position,
        ...identity(board, r.user_id, r.driver_name),
        result_status: r.result_status,
        num_laps: r.num_laps,
        grid_position: b?.grid_position ?? null,
        num_pit_stops: b?.num_pit_stops ?? null,
        penalties_seconds: b?.penalties_seconds ?? null,
        best_lap_time_ms: r.best_lap_time_ms,
        total_race_time: null,
        gap_to_leader_ms: r.gap_to_leader_ms,
      };
    }),
  };
}
