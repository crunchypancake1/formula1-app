export interface Meta {
  sessionUid: string;
  weekendLink: string;
  seasonLink: string | null;
  startedAt: string; // ISO
  track: string;
  country: string;
  totalLaps: number;
  sessionType: string;
  source: "game" | "derived";
  startWeather: string | null;
  endWeather: string | null;
  rained: boolean;
  safetyCars: number;
  virtualSafetyCars: number;
  redFlags: number;
  /** Safety-car deployments with the lap they began on (null when the lap can't be placed). */
  safetyCarEvents: { kind: string; time: number; lap: number | null }[];
  /** m_sessionTime at lights out; null when the game never sent LGOT. */
  raceStartTime: number | null;
}

export interface Driver {
  userId: number;
  name: string;
  anonymous: boolean;
  teamId: number;
  team: string;
  raceNumber: number;
  telemetryPublic: boolean;
}

export interface ResultRow {
  userId: number;
  position: number;
  grid: number;
  numLaps: number;
  stops: number;
  status: string;
  reason: string | null;
  bestLapMs: number | null;
  points: number | null;
  totalTime: number | null;
  penaltySec: number;
  numPenalties: number;
  /** Visual compound codes per stint and the lap each stint ended on. */
  stintCompounds: number[];
  stintEnds: number[];
}

export interface GridRow {
  userId: number;
  position: number;
  bestLapMs: number | null;
}

export interface SessionGrid {
  sessionType: string;
  rows: GridRow[];
}

export interface SprintRow {
  userId: number;
  position: number;
  grid: number;
  status: string;
}

export interface FastestLap {
  userId: number;
  lapMs: number;
  lap: number | null;
}

export interface CollisionRow {
  userId1: number;
  userId2: number;
  severity: number | null;
  lap: number | null;
}

export interface PenaltyRow {
  userId: number;
  otherUserId: number | null;
  type: string;
  infringement: string;
  seconds: number | null;
  lap: number | null;
  placesGained: number | null;
}

export interface RetirementRow {
  userId: number;
  reason: string;
  lap: number | null;
}

export interface OvertakeRow {
  overtakerId: number;
  overtakenId: number;
  lap: number | null;
}

export interface HistoryRow {
  userId: number;
  sessionUid: string;
  startedAt: string;
  trackId: number;
  position: number;
  grid: number;
  status: string;
  points: number | null;
}

export interface LapPositionRow {
  lap: number;
  order: number[]; // user ids by position, 0-filled holes removed
}

export interface SeasonRow {
  userId: number;
  before: number;
  after: number;
}

export interface RaceData {
  meta: Meta;
  drivers: Record<number, Driver>;
  result: ResultRow[];
  quali: SessionGrid | null;
  sprint: SprintRow[] | null;
  lapPositions: LapPositionRow[];
  /** lap times in ms per user; index 0 is lap 1, null when missing */
  laps: Record<number, (number | null)[]>;
  collisions: CollisionRow[];
  penalties: PenaltyRow[];
  retirements: RetirementRow[];
  overtakes: OvertakeRow[];
  fastest: FastestLap | null;
  trackId: number;
  history: HistoryRow[];
  season: SeasonRow[] | null;
}
