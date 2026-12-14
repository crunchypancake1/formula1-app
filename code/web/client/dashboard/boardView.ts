import type { SessionInfo, TimelineInfo } from "../../shared/api";
import type { BoardRow, SessionKind } from "../../shared/board";
import type { ClassificationRow } from "../../shared/classification";
import { displayEnum, formatGap, formatLapsDown, formatRaceTime, segmentLabel } from "../shared/format";

export type GapMode = "interval" | "leader";

/** Interval in races (as on TV); gap to the pole time elsewhere. */
export function defaultGapMode(kind: SessionKind): GapMode {
  return kind === "race" ? "interval" : "leader";
}

export function gapHeading(kind: SessionKind, mode: GapMode): string {
  if (kind === "race") return mode === "interval" ? "INTERVAL" : "LEADER";
  return mode === "leader" ? "TO P1" : "TO AHEAD";
}

export interface GapCell {
  text: string;
  /** Under a second to the car ahead: worth a highlight. */
  close: boolean;
}

export function gapCell(row: BoardRow, kind: SessionKind, mode: GapMode): GapCell {
  if (kind === "race") {
    if (row.state === "out") return { text: "DNF", close: false };
    if (row.state === "waiting") return { text: "—", close: false };
    if (row.position === 1) return { text: "LEADER", close: false };
    if (row.laps_down > 0) return { text: formatLapsDown(row.laps_down), close: false };
    const ms = mode === "interval" ? row.gap_ahead_ms : row.gap_leader_ms;
    return { text: formatGap(ms), close: mode === "interval" && ms != null && ms > 0 && ms < 1000 };
  }
  const ms = mode === "leader" ? row.gap_leader_ms : row.gap_ahead_ms;
  return { text: formatGap(ms), close: false };
}

export type LapTone = "session-best" | "personal-best" | null;

/** Purple when the last lap is the session's fastest, green when it is the driver's own best. */
export function lapTone(row: BoardRow, sessionFastest: number | null): LapTone {
  const last = row.last_lap_time_ms;
  if (last == null) return null;
  if (sessionFastest !== null && last === sessionFastest) return "session-best";
  if (row.best_lap_time_ms != null && last === row.best_lap_time_ms) return "personal-best";
  return null;
}

export function sessionFastest(board: readonly BoardRow[]): number | null {
  return board.reduce<number | null>((min, r) => {
    const ms = r.best_lap_time_ms;
    return ms != null && (min === null || ms < min) ? ms : min;
  }, null);
}

/** `▲2` / `▼1` against the grid slot, empty when unchanged or unknown. */
export function positionsGained(row: Pick<BoardRow, "grid_position" | "position">): { text: string; tone: "up" | "down" | null } {
  const grid = row.grid_position;
  if (!grid || row.position === null) return { text: "", tone: null };
  const delta = grid - row.position;
  if (delta > 0) return { text: `▲${delta}`, tone: "up" };
  if (delta < 0) return { text: `▼${-delta}`, tone: "down" };
  return { text: "–", tone: null };
}

export function driverTip(row: BoardRow, kind: SessionKind): string {
  const parts = [`#${row.race_number}`, row.team_display_name];
  if (kind === "race" && row.position !== null && row.grid_position) {
    parts.push(`P${row.position} from P${row.grid_position} on the grid`);
  }
  if (row.total_warnings) parts.push(`${row.total_warnings} ${row.total_warnings === 1 ? "warning" : "warnings"}`);
  return parts.join(" · ");
}

export interface Hero {
  /** Big text, or null when the big stat is the live countdown clock. */
  value: string | null;
  label: string;
  /** "Q2 · Top 10 advance" under the qualifying clock. */
  sub: string | null;
}

/** Races lead with the lap count; timed sessions lead with the countdown. */
export function heroFor(
  kind: SessionKind,
  session: SessionInfo,
  timeline: TimelineInfo | null | undefined,
  currentLap: number | null,
  cutoff: number | null
): Hero {
  const totalLaps = timeline?.total_laps || session.total_laps || 0;
  if (kind === "race" && totalLaps > 0) {
    return { value: `${currentLap ?? "—"} / ${totalLaps}`, label: "LAP", sub: null };
  }
  const segment = segmentLabel(session.session_type);
  const sub = [segment, cutoff ? `Top ${cutoff} advance` : null].filter(Boolean).join(" · ");
  return { value: null, label: kind === "race" ? "REMAINING" : "TIME LEFT", sub: sub || null };
}

/** The classification's gap column: winner's time, then gaps, laps down, or the retirement. */
export function classificationGap(
  row: ClassificationRow,
  leader: ClassificationRow | undefined,
  kind: SessionKind
): string {
  if (kind !== "race") {
    if (row.position === 1 || !leader?.best_lap_time_ms || row.best_lap_time_ms == null) return "—";
    return formatGap(row.best_lap_time_ms - leader.best_lap_time_ms);
  }
  switch (row.result_status) {
    case "DISQUALIFIED":
      return "DSQ";
    case "RETIRED":
    case "DID_NOT_FINISH":
      return "DNF";
    case "NOT_CLASSIFIED":
      return "NC";
    default:
      break;
  }
  if (row === leader) return row.total_race_time != null ? formatRaceTime(row.total_race_time) : "LEADER";
  if (leader?.num_laps != null && row.num_laps != null && leader.num_laps > row.num_laps) {
    return formatLapsDown(leader.num_laps - row.num_laps);
  }
  if (row.total_race_time != null && leader?.total_race_time != null) {
    return `+${(row.total_race_time - leader.total_race_time).toFixed(3)}`;
  }
  if (row.gap_to_leader_ms != null) return formatGap(row.gap_to_leader_ms);
  return row.result_status && row.result_status !== "FINISHED" ? displayEnum(row.result_status) : "—";
}
