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
  const modifiers = [size === "lg" ? "stat--lg" : "", align === "start" ? "stat--start" : ""].filter(Boolean);
  return (
    `<div class="${["stat", ...modifiers].join(" ")}">` +
    `<div class="stat__value mono"${clockAttribute}>${escapeHtml(value)}</div>` +
    `<div class="stat__label">${escapeHtml(label)}</div></div>`
  );
}
