import { escapeHtml } from "../../escape";

export interface BackLinkProps {
  href: string;
  label: string;
}

export function backLink({ href, label }: BackLinkProps): string {
  return `<a class="back-link" href="${escapeHtml(href)}">← ${escapeHtml(label)}</a>`;
}
