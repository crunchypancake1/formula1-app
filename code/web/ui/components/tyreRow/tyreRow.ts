import { escapeHtml } from "../../escape";

export interface TyreRowProps {
  tyre: string;
  count?: number;
  wear: string;
  remaining: string;
  fitted?: boolean;
}

export function tyreRow({ tyre, count = 1, wear, remaining, fitted = false }: TyreRowProps): string {
  const multiplier = count > 1 ? `<span class="tyre-row__count">×${count}</span>` : "";
  const modifier = fitted ? " tyre-row--fitted" : "";
  return (
    `<div class="tyre-row${modifier}"><span>${tyre}${multiplier}</span>` +
    `<span class="mono">${escapeHtml(wear)}</span><span class="mono">${escapeHtml(remaining)}</span>` +
    `<span class="tyre-row__fit">${fitted ? "Fitted" : ""}</span></div>`
  );
}
