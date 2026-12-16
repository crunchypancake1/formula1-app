import { escapeHtml } from "../../escape";

export type TrackStatusKind = "green" | "yellow" | "sc" | "vsc" | "red";

export interface TrackStatusProps {
  kind: TrackStatusKind;
  label: string;
}

export function trackStatus({ kind, label }: TrackStatusProps): string {
  return `<div class="track-status track-status--${kind}" role="status">${escapeHtml(label)}</div>`;
}
