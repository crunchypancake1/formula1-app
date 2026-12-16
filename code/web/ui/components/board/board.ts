import type { SessionKind, StatusKind } from "../../../shared/board";
import { escapeHtml } from "../../escape";
import { statusPill } from "../statusPill/statusPill";
import { teamBar } from "../teamBar/teamBar";
import { teamLogo } from "../teamLogo/teamLogo";
import { tyreButton } from "../tyreButton/tyreButton";
import type { TyreCompound } from "../tyre/tyre";

export const BOARD_FINAL_CLASS = "board--final";

export interface BoardParts {
  className: string;
  html: string;
}

export interface BoardIds {
  id: string;
  headId: string;
  rowsId: string;
}

export function board({ id, headId, rowsId }: BoardIds): string {
  return (
    `<div id="${escapeHtml(id)}" class="board">` +
    `<div id="${escapeHtml(headId)}" class="board__row board__row--head"></div>` +
    `<div id="${escapeHtml(rowsId)}" class="board__rows"></div></div>`
  );
}

type Cell = "pos" | "driver" | "gap" | "best" | "last" | "pits" | "grid" | "tyre" | "status";

function cell(name: Cell, content: string, options: { desktop?: boolean; modifiers?: readonly string[] } = {}): string {
  const classes = ["board__cell", `board__cell--${name}`, ...(options.modifiers ?? []).map((m) => `board__cell--${m}`)];
  if (options.desktop) classes.push("board__desktop");
  return `<span class="${classes.join(" ")}">${content}</span>`;
}

export interface BoardHeadProps {
  kind: SessionKind;
  final: boolean;
  gapLabel: string;
}

export function boardHead({ kind, final, gapLabel }: BoardHeadProps): string {
  const gapToggle = `<button type="button" class="board__gap-toggle" data-gap-toggle aria-label="Switch gap column">${escapeHtml(gapLabel)} ⇄</button>`;
  const pos = cell("pos", "POS");
  const driver = "<span>DRIVER</span>";
  const status = cell("status", "");
  if (final) {
    return kind === "race"
      ? pos + driver + cell("gap", "TIME / GAP") + cell("last", "LAPS", { desktop: true }) + cell("best", "BEST", { desktop: true }) + cell("pits", "PITS", { desktop: true }) + cell("grid", "±", { desktop: true }) + status
      : pos + driver + cell("best", "BEST") + cell("gap", "GAP P1") + status;
  }
  const tyre = cell("tyre", '<span class="board__desktop">TYRE</span>');
  return kind === "race"
    ? pos + driver + cell("gap", gapToggle) + cell("last", "LAST", { desktop: true }) + cell("best", "BEST", { desktop: true }) + cell("pits", "PITS", { desktop: true }) + cell("grid", "±", { desktop: true }) + tyre + status
    : pos + driver + cell("best", "BEST") + cell("gap", gapToggle) + cell("last", "LAST", { desktop: true }) + tyre + status;
}

export type LapTone = "session-best" | "personal-best";

export interface BoardValue {
  text: string;
  tone?: LapTone | null;
}

export interface BoardRowProps {
  kind: SessionKind;
  final: boolean;
  position: string;
  team: string;
  driver: string;
  driverTip?: string;
  status?: { kind: StatusKind; label: string } | null;
  gap: { text: string; close?: boolean; leader?: boolean; dnf?: boolean };
  best: BoardValue;
  last?: BoardValue;
  pits?: BoardValue;
  grid?: { text: string; tone: "up" | "down" | null };
  tyre?: { compound: TyreCompound; tip: string } | null;
  faded?: "out" | "idle" | null;
  you?: boolean;
}

function value({ text, tone }: BoardValue): string {
  const modifier = tone ? ` board__value--${tone}` : "";
  return `<span class="board__value mono${modifier}">${escapeHtml(text)}</span>`;
}

function driverCell(props: BoardRowProps): string {
  const name = props.driverTip
    ? `<button type="button" class="board__name" data-tip="${escapeHtml(props.driverTip)}">${escapeHtml(props.driver)}</button>`
    : `<span class="board__name">${escapeHtml(props.driver)}</span>`;
  const pill = props.status ? statusPill(props.status) : "";
  const sub = props.kind !== "race" && !props.final && pill ? `<span class="board__sub-status">${pill}</span>` : "";
  return cell("driver", `${teamBar({ team: props.team })}${teamLogo({ team: props.team })}<span class="board__driver-text">${name}${sub}</span>`);
}

function gapCell({ text, close, leader, dnf }: BoardRowProps["gap"]): string {
  const modifiers = [close ? "close" : "", leader ? "leader" : "", dnf ? "dnf" : ""].filter(Boolean);
  return cell("gap", escapeHtml(text), { modifiers });
}

function tyreCell(tyre: BoardRowProps["tyre"]): string {
  return cell("tyre", tyre ? tyreButton(tyre) : "");
}

function rowClass({ faded, you }: BoardRowProps): string {
  const classes = ["board__row"];
  if (faded) classes.push(`board__row--${faded}`);
  if (you) classes.push("board__row--you");
  return classes.join(" ");
}

const BLANK: BoardValue = { text: "" };

export function boardRow(props: BoardRowProps): BoardParts {
  const last = props.last ?? BLANK;
  const pits = props.pits ?? BLANK;
  const grid = props.grid ?? { text: "", tone: null };
  const pos = cell("pos", escapeHtml(props.position));
  const driver = driverCell(props);
  const gap = gapCell(props.gap);
  const status = cell("status", props.status ? statusPill(props.status) : "");
  const gridCell = cell("grid", escapeHtml(grid.text), { desktop: true, modifiers: grid.tone ? [grid.tone] : [] });
  const raceCells = (tail: string) =>
    pos + driver + gap + cell("last", value(last), { desktop: true }) + cell("best", value(props.best), { desktop: true }) + cell("pits", value(pits), { desktop: true }) + gridCell + tail;
  let html: string;
  if (props.kind === "race") html = raceCells(props.final ? status : tyreCell(props.tyre) + status);
  else if (props.final) html = pos + driver + cell("best", value(props.best)) + gap + status;
  else html = pos + driver + cell("best", value(props.best)) + gap + cell("last", value(last), { desktop: true }) + tyreCell(props.tyre) + status;
  return { className: rowClass(props), html };
}

export function boardCutoff(top: number): BoardParts {
  return { className: "board__row board__row--cutoff", html: `<span>CUTOFF — TOP ${top} ADVANCE</span>` };
}
