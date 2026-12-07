export type SessionKind = "race" | "qualifying" | "practice";

/** A car whose newest frame trails the session's newest frame by more than this has stopped sending. */
export const STALE_MS = 10_000;

/** 2026's 22-car grid advances the top 16 from Q1/SQ1 and the top 10 from Q2/SQ2. */
export const QUALI_CUTOFFS: Readonly<Record<string, number>> = {
  QUALIFYING_1: 16,
  QUALIFYING_2: 10,
  SPRINT_SHOOTOUT_1: 16,
  SPRINT_SHOOTOUT_2: 10,
};

/** The segment whose classification decides who is still running in this one. */
export const PREVIOUS_SEGMENT: Readonly<Record<string, string>> = {
  QUALIFYING_2: "QUALIFYING_1",
  QUALIFYING_3: "QUALIFYING_2",
  SPRINT_SHOOTOUT_2: "SPRINT_SHOOTOUT_1",
  SPRINT_SHOOTOUT_3: "SPRINT_SHOOTOUT_2",
};

export function sessionKind(sessionType: string): SessionKind {
  if (sessionType.includes("RACE")) return "race";
  if (sessionType.includes("QUALIFYING") || sessionType.includes("SHOOTOUT")) return "qualifying";
  return "practice";
}

export type DriverState = "running" | "pit" | "finished" | "out" | "waiting";

export type StatusKind = "dnf" | "pit" | "penalty" | "overtake" | "outlap" | "push" | "inlap";

export interface Status {
  kind: StatusKind;
  label: string;
}

export interface BoardRow {
  user_id: number;
  driver_name: string;
  team_name: string;
  team_display_name: string;
  race_number: number;

  /** Position shown on the board: null for cars that are out or have no frame. */
  position: number | null;
  grid_position: number | null;
  state: DriverState;
  status: Status | null;

  /** Race: the game's gap to the leader. Qualifying/practice: best lap minus P1's best lap. */
  gap_leader_ms: number | null;
  /** Race: the game's gap to the car ahead. Qualifying/practice: best lap minus the car ahead's best lap. */
  gap_ahead_ms: number | null;
  /** Whole laps behind the leader; 0 on the lead lap. */
  laps_down: number;

  current_lap_num: number | null;
  current_lap_invalid: boolean | null;
  last_lap_time_ms: number | null;
  best_lap_time_ms: number | null;
  sector1_time_ms: number | null;
  sector2_time_ms: number | null;

  visual_tyre_compound: string | null;
  tyres_age_laps: number | null;
  num_pit_stops: number | null;
  penalties_seconds: number | null;
  total_warnings: number | null;

  overtake_active: boolean | null;
  pit_status: string | null;
  result_status: string | null;
  driver_status: string | null;
  retirement_reason: string | null;

  lap_distance: number | null;
  speed: number | null;
}

const RETIRED_RESULTS = new Set(["RETIRED", "DID_NOT_FINISH", "DISQUALIFIED", "NOT_CLASSIFIED"]);

export function isRetiredResult(resultStatus: string | null): boolean {
  return resultStatus !== null && RETIRED_RESULTS.has(resultStatus);
}

/** Whole laps `distance` trails `leaderDistance` by; 0 when either is unknown. */
export function lapsDown(
  leaderDistance: number | null,
  distance: number | null,
  trackLength: number | null
): number {
  if (leaderDistance === null || distance === null || !trackLength || trackLength <= 0) return 0;
  return Math.max(0, Math.floor((leaderDistance - distance) / trackLength));
}

/** The highest lap any car on the lead lap is on. */
export function currentLapOf(board: readonly BoardRow[]): number | null {
  return board.reduce<number | null>((max, r) => {
    if (r.state === "out" || r.current_lap_num == null) return max;
    return max === null ? r.current_lap_num : Math.max(max, r.current_lap_num);
  }, null);
}

export type MeState = "waiting" | "racing" | "pit" | "retired" | "finished" | "ended" | "eliminated";

/** Which `/me` layout a driver's row calls for. */
export function meState(row: BoardRow, ended: boolean): MeState {
  if (ended) return "ended";
  switch (row.state) {
    case "waiting":
      return "waiting";
    case "out":
      return "retired";
    case "finished":
      return "finished";
    case "pit":
      return "pit";
    default:
      return "racing";
  }
}

export interface Neighbours {
  ahead: BoardRow | null;
  behind: BoardRow | null;
}

/** The cars either side of `userId` among those still on the timing tower. */
export function neighboursOf(board: readonly BoardRow[], userId: number): Neighbours {
  const onTrack = board.filter((r) => r.position !== null);
  const i = onTrack.findIndex((r) => r.user_id === userId);
  if (i < 0) return { ahead: null, behind: null };
  return { ahead: onTrack[i - 1] ?? null, behind: onTrack[i + 1] ?? null };
}
