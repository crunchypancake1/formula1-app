import type { BoardRow, SessionKind } from "../../shared/board";
import type { ClassificationRow } from "../../shared/classification";
import { boardCutoff, boardRow, tyreCompound, type BoardRowProps } from "../../ui/components";
import { formatLapTime } from "../shared/format";
import type { KeyedItem } from "../shared/keyed";
import { tyreTip } from "../shared/tyres";
import {
  classificationGap,
  driverTip,
  gapCell,
  lapTone,
  positionsGained,
  sessionFastest,
  type GapMode,
} from "./boardView";

function tyreOf(row: BoardRow): BoardRowProps["tyre"] {
  if (row.visual_tyre_compound == null) return null;
  return { compound: tyreCompound(row.visual_tyre_compound), tip: tyreTip(row.visual_tyre_compound, row.tyres_age_laps, row.num_pit_stops) };
}

function fadedOf(row: BoardRow): BoardRowProps["faded"] {
  if (row.state === "out") return "out";
  return row.state === "pit" || row.state === "waiting" ? "idle" : null;
}

export function boardItems(
  board: readonly BoardRow[],
  kind: SessionKind,
  mode: GapMode,
  cutoff: number | null,
  youId: number | null
): KeyedItem[] {
  const fastest = sessionFastest(board);
  const items: KeyedItem[] = [];

  board.forEach((row, i) => {
    if (cutoff && i === cutoff && board.length > cutoff) items.push({ key: "cutoff", ...boardCutoff(cutoff) });

    const gap = gapCell(row, kind, mode);
    const best = row.best_lap_time_ms;
    const parts = boardRow({
      kind,
      final: false,
      position: String(row.position ?? "—"),
      team: row.team_name,
      driver: row.driver_name,
      driverTip: driverTip(row, kind),
      status: row.status,
      gap: { text: gap.text, close: gap.close, leader: row.position === 1 && kind === "race", dnf: row.state === "out" },
      last: { text: formatLapTime(row.last_lap_time_ms), tone: lapTone(row, fastest) },
      best: { text: formatLapTime(best), tone: kind !== "race" && best !== null && best === fastest ? "session-best" : null },
      pits: { text: String(row.num_pit_stops ?? "—") },
      grid: positionsGained(row),
      tyre: tyreOf(row),
      faded: fadedOf(row),
      you: youId !== null && row.user_id === youId,
    });
    items.push({ key: String(row.user_id), ...parts });
  });
  return items;
}

export function classificationItems(
  rows: readonly ClassificationRow[],
  kind: SessionKind,
  youId: number | null
): KeyedItem[] {
  const sorted = [...rows].sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
  const leader = sorted[0];
  return sorted.map((row) => {
    const parts = boardRow({
      kind,
      final: true,
      position: String(row.position ?? "—"),
      team: row.team_name,
      driver: row.driver_name,
      status: row.penalties_seconds ? { kind: "penalty", label: `+${row.penalties_seconds}s` } : null,
      gap: { text: classificationGap(row, leader, kind) },
      last: { text: String(row.num_laps ?? "—") },
      best: { text: formatLapTime(row.best_lap_time_ms) },
      pits: { text: String(row.num_pit_stops ?? "—") },
      grid: positionsGained({ grid_position: row.grid_position, position: row.position }),
      faded: row.result_status && row.result_status !== "FINISHED" && row.result_status !== "ACTIVE" ? "out" : null,
      you: youId !== null && row.user_id === youId,
    });
    return { key: String(row.user_id), ...parts };
  });
}
