import { escapeHtml } from "./escape";

export function dataAttributes(data: Readonly<Record<string, string>> | undefined): string {
  if (!data) return "";
  return Object.entries(data)
    .map(([name, value]) => ` data-${name}="${escapeHtml(value)}"`)
    .join("");
}
