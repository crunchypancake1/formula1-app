import { escapeHtml } from "../../escape";

export interface NoteProps {
  text: string;
  id?: string;
  dim?: boolean;
}

export function note({ text, id, dim = false }: NoteProps): string {
  const idAttribute = id === undefined ? "" : ` id="${escapeHtml(id)}"`;
  return `<span class="note${dim ? " note--dim" : ""}"${idAttribute}>${escapeHtml(text)}</span>`;
}
