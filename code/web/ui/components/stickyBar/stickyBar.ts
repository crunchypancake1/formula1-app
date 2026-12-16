import { escapeHtml } from "../../escape";
import { buttonLink } from "../buttonLink/buttonLink";
import { trackDot } from "../trackDot/trackDot";
import type { TrackStatusKind } from "../trackStatus/trackStatus";

export interface StickyBarFrameProps {
  id: string;
}

export function stickyBarFrame({ id }: StickyBarFrameProps): string {
  return `<div id="${escapeHtml(id)}" class="sticky-bar" hidden></div>`;
}

export interface StickyBarProps {
  kind: TrackStatusKind;
  label: string;
  readout?: { text: string; clock?: boolean } | null;
  yourRace: boolean;
}

export function stickyBar({ kind, label, readout, yourRace }: StickyBarProps): string {
  const clock = readout?.clock ? " data-clock" : "";
  const value = readout ? `<span class="mono"${clock}>${escapeHtml(readout.text)}</span>` : "";
  const action = yourRace ? `<span class="sticky-bar__action">${buttonLink({ href: "/me", label: "Your race →", size: "small" })}</span>` : "";
  return `${trackDot({ kind })}<span class="sticky-bar__label">${escapeHtml(label)}</span>${value}${action}`;
}
