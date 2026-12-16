import { escapeHtml } from "../../escape";

export interface MutedTextProps {
  text: string;
  hint?: string;
  tag?: "p" | "div";
}

export function mutedText({ text, hint, tag = "p" }: MutedTextProps): string {
  const extra = hint === undefined ? "" : `<span class="hint">${escapeHtml(hint)}</span>`;
  return `<${tag} class="muted">${escapeHtml(text)}${extra}</${tag}>`;
}
