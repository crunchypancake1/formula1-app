import { escapeHtml } from "../../escape";
import { teamTextColor } from "../../teams";
import { statusPill } from "../statusPill/statusPill";
import { teamBar } from "../teamBar/teamBar";

export interface BattleRowProps {
  team: string;
  driver: string;
  you?: boolean;
  tyre?: string;
  gap?: string;
  trend?: string;
  close?: boolean;
  boost?: boolean;
}

export function battleRow({ team, driver, you = false, tyre = "", gap = "", trend = "", close = false, boost = false }: BattleRowProps): string {
  const bar = teamBar({ team });
  if (you) {
    const pill = boost ? statusPill({ kind: "overtake", label: "BOOST" }) : "";
    return `<div class="battle__row battle__row--you">${bar}<span class="battle__name">${escapeHtml(driver)} <span class="muted">(you)</span></span>${tyre}${pill}</div>`;
  }
  const rowModifier = close ? " battle__row--close" : "";
  const gapModifier = close ? " battle__gap--close" : "";
  return (
    `<div class="battle__row${rowModifier}">${bar}` +
    `<span class="battle__name battle__name--team" style="--team-text: ${teamTextColor(team)}">${escapeHtml(driver)}</span>${tyre}` +
    `<span class="battle__gap mono${gapModifier}">${escapeHtml(gap)} <span class="battle__trend">${escapeHtml(trend)}</span></span></div>`
  );
}

export interface BattleProps {
  rows: readonly string[];
}

export function battle({ rows }: BattleProps): string {
  return `<div class="battle">${rows.join("")}</div>`;
}
