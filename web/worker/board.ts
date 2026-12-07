import type { LiveDriver } from "@f1/db";
import {
  isRetiredResult,
  lapsDown,
  STALE_MS,
  type BoardRow,
  type DriverState,
  type SessionKind,
  type Status,
} from "../shared/board";

export interface BoardContext {
  kind: SessionKind;
  sessionType: string;
  trackLength: number | null;
  /** Drivers eliminated in an earlier qualifying segment. */
  eliminated?: ReadonlySet<number>;
}

function classify(d: LiveDriver, kind: SessionKind, stale: boolean): DriverState {
  if (d.frame_at === null) return "waiting";
  if (d.result_status === "FINISHED") return "finished";
  if (isRetiredResult(d.result_status) || d.retirement_reason !== null) return "out";
  if (kind === "race" && stale) return "out";
  if (stale || d.pit_status === "PITTING" || d.pit_status === "IN_PIT_AREA") return "pit";
  return "running";
}

function statusFor(d: LiveDriver, state: DriverState, kind: SessionKind): Status | null {
  if (state === "out") return { kind: "dnf", label: "DNF" };
  if (state === "pit") return { kind: "pit", label: "PIT" };
  if (state === "waiting") return kind === "race" ? null : { kind: "pit", label: "PIT" };
  if (d.penalties_seconds != null && d.penalties_seconds > 0) {
    return { kind: "penalty", label: `+${d.penalties_seconds}s` };
  }
  if (kind === "race") {
    return d.overtake_active ? { kind: "overtake", label: "OVERTAKE" } : null;
  }
  switch (d.driver_status) {
    case "OUT_LAP":
      return { kind: "outlap", label: "OUT LAP" };
    case "FLYING_LAP":
      return { kind: "push", label: "PUSH" };
    case "IN_LAP":
      return { kind: "inlap", label: "IN LAP" };
    default:
      return null;
  }
}

function byNullsLast(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

/**
 * Orders the roster into the timing tower.
 *
 * Race: cars still running (or finished) in game-position order, then cars that
 * are out in last-known order, then cars with no frame yet. Qualifying and
 * practice: best lap first, cars without a time last. A car that stopped
 * sending frames is "pit" in qualifying and practice (it is in the garage) and
 * "out" in a race.
 *
 * Pure over its input so it can be tested without a database.
 */
export function buildBoard(drivers: readonly LiveDriver[], ctx: BoardContext): BoardRow[] {
  const newest = drivers.reduce((max, d) => (d.frame_at && d.frame_at.getTime() > max ? d.frame_at.getTime() : max), 0);

  const visible = drivers.filter(
    (d) => !ctx.eliminated?.has(d.user_id) && !(ctx.kind === "qualifying" && d.result_status === "INACTIVE")
  );

  const annotated = visible.map((d) => {
    const stale = d.frame_at !== null && newest - d.frame_at.getTime() > STALE_MS;
    const state = classify(d, ctx.kind, stale);
    return { d, state };
  });

  const racing = ctx.kind === "race";
  const live = annotated.filter((a) => a.state === "running" || a.state === "pit" || a.state === "finished");
  const out = annotated.filter((a) => a.state === "out");
  const waiting = annotated.filter((a) => a.state === "waiting");

  let ordered: typeof annotated;
  if (racing) {
    live.sort((a, b) => byNullsLast(a.d.position, b.d.position) || a.d.user_id - b.d.user_id);
    out.sort((a, b) => byNullsLast(a.d.position, b.d.position) || a.d.user_id - b.d.user_id);
    waiting.sort((a, b) => a.d.car_index - b.d.car_index);
    ordered = [...live, ...out, ...waiting];
  } else {
    const all = [...live, ...out, ...waiting];
    all.sort(
      (a, b) =>
        byNullsLast(a.d.best_lap_time_ms, b.d.best_lap_time_ms) ||
        byNullsLast(a.d.position, b.d.position) ||
        a.d.car_index - b.d.car_index
    );
    ordered = all;
  }

  const leader = racing ? live[0]?.d : undefined;
  const leaderDistance = leader?.total_distance ?? null;
  // Once the leader has the flag its distance keeps growing on the cool-down lap, so laps down are counted by lap number instead.
  const leaderFinished = racing && live[0]?.state === "finished";
  const fastest = !racing ? (ordered.find((a) => a.d.best_lap_time_ms !== null)?.d.best_lap_time_ms ?? null) : null;

  let displayed = 0;
  let prevBest: number | null = null;
  return ordered.map(({ d, state }) => {
    const shown = racing && (state === "out" || state === "waiting") ? null : ++displayed;
    const best = d.best_lap_time_ms;

    let gapLeader: number | null;
    let gapAhead: number | null;
    let down = 0;
    if (racing) {
      if (state === "running" || state === "pit") {
        down = leaderFinished
          ? Math.max(0, (leader?.current_lap_num ?? 0) - (d.current_lap_num ?? 0))
          : lapsDown(leaderDistance, d.total_distance, ctx.trackLength);
      }
      gapLeader = shown !== null && shown > 1 ? d.gap_to_leader_ms : null;
      gapAhead = shown !== null && shown > 1 ? d.gap_to_car_ahead_ms : null;
    } else {
      gapLeader = best !== null && fastest !== null && best !== fastest ? best - fastest : null;
      gapAhead = best !== null && prevBest !== null && best !== prevBest ? best - prevBest : null;
      if (best !== null) prevBest = best;
    }

    return {
      user_id: d.user_id,
      driver_name: d.driver_name,
      team_name: d.team_name,
      team_display_name: d.team_display_name,
      race_number: d.race_number,
      position: shown,
      grid_position: d.grid_position,
      state,
      status: statusFor(d, state, ctx.kind),
      gap_leader_ms: gapLeader,
      gap_ahead_ms: gapAhead,
      laps_down: down,
      current_lap_num: d.current_lap_num,
      current_lap_invalid: d.current_lap_invalid,
      last_lap_time_ms: d.last_lap_time_ms,
      best_lap_time_ms: best,
      sector1_time_ms: d.sector1_time_ms,
      sector2_time_ms: d.sector2_time_ms,
      visual_tyre_compound: d.visual_tyre_compound,
      tyres_age_laps: d.tyres_age_laps,
      num_pit_stops: d.num_pit_stops,
      penalties_seconds: d.penalties_seconds,
      total_warnings: d.total_warnings,
      overtake_active: d.overtake_active,
      pit_status: d.pit_status,
      result_status: d.result_status,
      driver_status: d.driver_status,
      retirement_reason: d.retirement_reason,
      lap_distance: d.lap_distance,
      speed: d.speed,
    };
  });
}

