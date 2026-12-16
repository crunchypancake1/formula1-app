import { escapeHtml } from "../../escape";

export interface PanelHeadProps {
  title: string;
  titleId?: string;
  aside?: string;
}

export function panelHead({ title, titleId, aside = "" }: PanelHeadProps): string {
  const id = titleId === undefined ? "" : ` id="${escapeHtml(titleId)}"`;
  return `<div class="panel-head"><h2 class="panel-head__title"${id}>${escapeHtml(title)}</h2>${aside}</div>`;
}
