import { escapeHtml } from "../../escape";

export type ChipTone = "grey" | "amber" | "red" | "green" | "purple" | "yellow" | "blue";

export interface ChipProps {
  tone: ChipTone;
  label: string;
}

export function chip({ tone, label }: ChipProps): string {
  return `<span class="chip chip--${tone}">${escapeHtml(label)}</span>`;
}
