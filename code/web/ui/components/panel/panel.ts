import { escapeHtml } from "../../escape";
import { panelHead } from "../panelHead/panelHead";

export interface PanelProps {
  id?: string;
  title?: string;
  titleId?: string;
  aside?: string;
  body: string;
}

export function panel({ id, title, titleId, aside, body }: PanelProps): string {
  const head = title === undefined ? "" : panelHead({ title, titleId, aside });
  const idAttribute = id === undefined ? "" : ` id="${escapeHtml(id)}"`;
  return `<section class="panel"${idAttribute}>${head}${body}</section>`;
}
