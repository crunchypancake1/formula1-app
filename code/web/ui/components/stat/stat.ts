import { escapeHtml } from "../../escape";

export interface StatProps {
  value: string;
  label: string;
  size?: "md" | "lg";
  align?: "start" | "end";
  clock?: boolean;
}

export function stat({ value, label, size = "md", align = "end", clock = false }: StatProps): string {
  const clockAttribute = clock ? " data-clock" : "";
  return (
    `<div class="stat stat--${size} stat--${align}">` +
    `<div class="stat__value mono"${clockAttribute}>${escapeHtml(value)}</div>` +
    `<div class="stat__label">${escapeHtml(label)}</div></div>`
  );
}
