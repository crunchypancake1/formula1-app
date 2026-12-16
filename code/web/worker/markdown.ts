import { escapeHtml } from "../ui/escape";

function inline(s: string): string {
  return s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
}

/** Renders the article markdown subset: paragraphs, `## ` subheadings, `**bold**` and `*italic*`. Nothing else is interpreted. */
export function renderMarkdown(source: string): string {
  return escapeHtml(source)
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => (block.startsWith("## ") ? `<h2>${inline(block.slice(3))}</h2>` : `<p>${inline(block)}</p>`))
    .join("\n");
}
