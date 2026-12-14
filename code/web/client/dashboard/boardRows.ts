import type { BoardRow, SessionKind } from "../../shared/board";
import type { ClassificationRow } from "../../shared/classification";
import { escapeHtml, formatLapTime } from "../shared/format";
import type { KeyedItem } from "../shared/keyed";
import { teamColor, teamLogoHtml } from "../shared/teams";
import { tyreIconHtml, tyreTip } from "../shared/tyres";
import {
  classificationGap,
  driverTip,
  gapCell,
  lapTone,
  positionsGained,
  sessionFastest,
  type GapMode,
} from "./boardView";

function chip(row: BoardRow): string {
  return row.status ? `<span class="status ${row.status.kind}">${escapeHtml(row.status.label)}</span>` : "";
}

function driverCell(row: BoardRow, kind: SessionKind): string {
  const name = `<button type="button" class="name" data-tip="${escapeHtml(driverTip(row, kind))}">${escapeHtml(row.driver_name)}</button>`;
  const sub = kind !== "race" && row.status ? `<span class="sub-status">${chip(row)}</span>` : "";
  return (
    `<span class="c-driver"><span class="team-bar" style="background:${teamColor(row.team_name)}"></span>` +
    teamLogoHtml(row.team_name) +
    `<span class="driver-text">${name}${sub}</span></span>`
  );
}

function tyreCell(row: BoardRow): string {
  if (row.visual_tyre_compound == null) return `<span class="c-tyre"></span>`;
  const tip = escapeHtml(tyreTip(row.visual_tyre_compound, row.tyres_age_laps, row.num_pit_stops));
  return `<span class="c-tyre"><button type="button" class="tyre-btn" data-tip="${tip}" aria-label="${tip}">${tyreIconHtml(row.visual_tyre_compound)}</button></span>`;
}

function lapCell(ms: number | null, tone: string | null): string {
  return `<span class="mono ${tone ?? ""}">${formatLapTime(ms)}</span>`;
}

function rowClass(row: BoardRow, youId: number | null): string {
  const cls = ["row"];
  if (row.state === "out") cls.push("out");
  else if (row.state === "pit" || row.state === "waiting") cls.push("idle");
  if (youId !== null && row.user_id === youId) cls.push("you");
  return cls.join(" ");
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
    if (cutoff && i === cutoff && board.length > cutoff) {
      items.push({
        key: "cutoff",
        className: "row cutoff",
        html: `<span>CUTOFF — TOP ${cutoff} ADVANCE</span>`,
      });
    }

    const gap = gapCell(row, kind, mode);
    const gapHtml = `<span class="c-gap mono${gap.close ? " close" : ""}${row.position === 1 && kind === "race" ? " leader" : ""}${row.state === "out" ? " dnf" : ""}">${escapeHtml(gap.text)}</span>`;
    const pos = `<span class="c-pos">${row.position ?? "—"}</span>`;
    let html: string;

    if (kind === "race") {
      const grid = positionsGained(row);
      html =
        pos +
        driverCell(row, kind) +
        gapHtml +
        `<span class="c-last desk">${lapCell(row.last_lap_time_ms, lapTone(row, fastest))}</span>` +
        `<span class="c-best desk">${lapCell(row.best_lap_time_ms, null)}</span>` +
        `<span class="c-pits desk mono">${row.num_pit_stops ?? "—"}</span>` +
        `<span class="c-grid desk ${grid.tone ?? ""}">${grid.text}</span>` +
        tyreCell(row) +
        `<span class="c-status">${chip(row)}</span>`;
    } else {
      html =
        pos +
        driverCell(row, kind) +
        `<span class="c-best">${lapCell(row.best_lap_time_ms, row.best_lap_time_ms !== null && row.best_lap_time_ms === fastest ? "session-best" : null)}</span>` +
        gapHtml +
        `<span class="c-last desk">${lapCell(row.last_lap_time_ms, lapTone(row, fastest))}</span>` +
        tyreCell(row) +
        `<span class="c-status">${chip(row)}</span>`;
    }
    items.push({ key: String(row.user_id), className: rowClass(row, youId), html });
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
    const grid = positionsGained({ grid_position: row.grid_position, position: row.position });
    const gap = classificationGap(row, leader, kind);
    const penalty = row.penalties_seconds ? `<span class="status penalty">+${row.penalties_seconds}s</span>` : "";
    const html =
      `<span class="c-pos">${row.position ?? "—"}</span>` +
      `<span class="c-driver"><span class="team-bar" style="background:${teamColor(row.team_name)}"></span>${teamLogoHtml(row.team_name)}<span class="driver-text"><span class="name">${escapeHtml(row.driver_name)}</span></span></span>` +
      (kind === "race"
        ? `<span class="c-gap mono">${escapeHtml(gap)}</span>` +
          `<span class="c-last desk mono">${row.num_laps ?? "—"}</span>` +
          `<span class="c-best desk mono">${formatLapTime(row.best_lap_time_ms)}</span>` +
          `<span class="c-pits desk mono">${row.num_pit_stops ?? "—"}</span>` +
          `<span class="c-grid desk ${grid.tone ?? ""}">${grid.text}</span>`
        : `<span class="c-best mono">${formatLapTime(row.best_lap_time_ms)}</span><span class="c-gap mono">${escapeHtml(gap)}</span>`) +
      `<span class="c-status">${penalty}</span>`;
    return {
      key: String(row.user_id),
      className: `row${youId !== null && row.user_id === youId ? " you" : ""}${row.result_status && row.result_status !== "FINISHED" && row.result_status !== "ACTIVE" ? " out" : ""}`,
      html,
    };
  });
}
