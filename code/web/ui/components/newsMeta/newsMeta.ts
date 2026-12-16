import { escapeHtml } from "../../escape";

export interface NewsMetaProps {
  text: string;
}

export function newsMeta({ text }: NewsMetaProps): string {
  return `<div class="news-meta">${escapeHtml(text)}</div>`;
}
