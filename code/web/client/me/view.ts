import type { BoardRow } from "../../shared/board";
import type { EliminatedInfo } from "../../shared/api";
import { displayEnum, formatLapTime, segmentLabel } from "../shared/format";

export type Trend = "closing" | "opening" | "steady";

/** How a gap has moved across the last few polls; changes under `thresholdMs` count as steady. */
export function gapTrend(history: readonly number[], thresholdMs = 150): Trend {
  if (history.length < 2) return "steady";
  const delta = history[history.length - 1] - history[0];
  if (delta <= -thresholdMs) return "closing";
  if (delta >= thresholdMs) return "opening";
  return "steady";
}

export const TREND_GLYPH: Record<Trend, string> = { closing: "↘", opening: "↗", steady: "" };

/** Pushes `value` onto a bounded history. */
export function pushHistory(history: number[] | undefined, value: number | null, max = 6): number[] {
  const next = history ? [...history] : [];
  if (value !== null) next.push(value);
  return next.slice(-max);
}

/** Green at no wear through amber to red, for the tyre diagram. */
export function wearColor(wear: number | null | undefined): string {
  if (wear == null) return "#3a3a46";
  const w = Math.min(100, Math.max(0, wear));
  const hue = Math.round(130 - w * 1.3);
  return `hsl(${hue} 65% 38%)`;
}

export function retiredMessage(row: Pick<BoardRow, "current_lap_num" | "retirement_reason" | "result_status">): string {
  const lap = row.current_lap_num ? ` on lap ${row.current_lap_num}` : "";
  const reason = row.retirement_reason && row.retirement_reason !== "FINISHED" ? ` — ${displayEnum(row.retirement_reason)}` : "";
  if (row.result_status === "DISQUALIFIED") return `You were disqualified${lap}`;
  return row.retirement_reason === "FINISHED" ? `You left the session${lap}` : `You retired${lap}${reason}`;
}

/** The viewer's penalty summary for the identity strip: "2 warnings · +5s". */
export function penaltySummary(row: Pick<BoardRow, "total_warnings" | "penalties_seconds">): string | null {
  const parts: string[] = [];
  if (row.total_warnings) parts.push(`${row.total_warnings} ${row.total_warnings === 1 ? "warning" : "warnings"}`);
  if (row.penalties_seconds) parts.push(`+${row.penalties_seconds}s`);
  return parts.length ? parts.join(" · ") : null;
}

/** "Out in Q1 — P17, 1:24.312" */
export function eliminatedMessage(info: EliminatedInfo | null | undefined): string {
  if (!info) return "You are not in this session";
  const segment = segmentLabel(info.segment) ?? displayEnum(info.segment);
  const detail = [info.position != null ? `P${info.position}` : null, info.best_lap_time_ms != null ? formatLapTime(info.best_lap_time_ms) : null]
    .filter(Boolean)
    .join(", ");
  return `Out in ${segment}${detail ? ` — ${detail}` : ""}`;
}

/** The retired banner's second line: provisional position, or what to expect. */
export function retiredDetail(kind: "race" | "qualifying" | "practice" | undefined, position: number | null | undefined): string {
  if (position != null) return `Provisional position: P${position}`;
  return `Your result appears here once the ${kind === "race" ? "race" : "session"} is classified.`;
}
