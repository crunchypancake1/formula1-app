import type { TyreSetInfo } from "../../shared/api";
import { displayEnum } from "./format";

export type TyreClass = "soft" | "medium" | "hard" | "inter" | "wet" | "unknown";

export function tyreClass(visual: string | null | undefined): TyreClass {
  switch (visual) {
    case "SOFT":
      return "soft";
    case "MEDIUM":
      return "medium";
    case "HARD":
      return "hard";
    case "INTER":
      return "inter";
    case "WET":
      return "wet";
    default:
      return "unknown";
  }
}

export function tyreLetter(visual: string | null | undefined): string {
  switch (visual) {
    case "SOFT":
      return "S";
    case "MEDIUM":
      return "M";
    case "HARD":
      return "H";
    case "INTER":
      return "I";
    case "WET":
      return "W";
    default:
      return "?";
  }
}

/** The circled compound letter used on the board, the battle panel and the tyre-set list. */
export function tyreIconHtml(visual: string | null | undefined): string {
  return `<span class="tyre ${tyreClass(visual)}">${tyreLetter(visual)}</span>`;
}

/** "Medium · 10 laps · 1 stop" */
export function tyreTip(visual: string | null | undefined, ageLaps: number | null | undefined, stops: number | null | undefined): string {
  const parts = [displayEnum(visual ?? "") || "Unknown tyre"];
  if (ageLaps != null) parts.push(`${ageLaps} ${ageLaps === 1 ? "lap" : "laps"}`);
  if (stops != null) parts.push(`${stops} ${stops === 1 ? "stop" : "stops"}`);
  return parts.join(" · ");
}

const COMPOUND_ORDER = ["SOFT", "MEDIUM", "HARD", "INTER", "WET"];

export interface TyreGroup {
  visual_compound: string;
  wear: number;
  life_span: number;
  fitted: boolean;
  /** Identical unused sets folded into this row. */
  count: number;
  sets: TyreSetInfo[];
}

/**
 * The fitted set first and always on its own row, then identical unused sets
 * collapsed (same compound, wear and life), ordered S/M/H/I/W then lowest wear.
 * Used sets stay individual: their wear differs anyway.
 */
export function groupTyreSets(sets: readonly TyreSetInfo[]): TyreGroup[] {
  const fitted = sets.filter((s) => s.fitted);
  const rest = sets.filter((s) => !s.fitted);

  const groups: TyreGroup[] = fitted.map((s) => ({
    visual_compound: s.visual_compound,
    wear: s.wear,
    life_span: s.life_span,
    fitted: true,
    count: 1,
    sets: [s],
  }));

  const unused = new Map<string, TyreGroup>();
  const others: TyreGroup[] = [];
  for (const s of rest) {
    const group: TyreGroup = {
      visual_compound: s.visual_compound,
      wear: s.wear,
      life_span: s.life_span,
      fitted: false,
      count: 1,
      sets: [s],
    };
    if (s.wear === 0) {
      const key = `${s.visual_compound}|${s.wear}|${s.life_span}`;
      const existing = unused.get(key);
      if (existing) {
        existing.count += 1;
        existing.sets.push(s);
        continue;
      }
      unused.set(key, group);
    }
    others.push(group);
  }

  const rank = (c: string) => {
    const i = COMPOUND_ORDER.indexOf(c);
    return i < 0 ? COMPOUND_ORDER.length : i;
  };
  others.sort((a, b) => rank(a.visual_compound) - rank(b.visual_compound) || a.wear - b.wear);
  return [...groups, ...others];
}
