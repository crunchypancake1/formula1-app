export type ClassificationSource = "game" | "derived" | "provisional";

export interface ClassificationRow {
  user_id: number;
  position: number | null;
  driver_name: string;
  team_name: string;
  race_number: number | null;
  result_status: string | null;
  num_laps: number | null;
  grid_position: number | null;
  num_pit_stops: number | null;
  penalties_seconds: number | null;
  best_lap_time_ms: number | null;
  /** Seconds. Null when the race time is unknown (derived with missing laps, provisional). */
  total_race_time: number | null;
  gap_to_leader_ms: number | null;
}

export interface Classification {
  source: ClassificationSource;
  rows: ClassificationRow[];
}

