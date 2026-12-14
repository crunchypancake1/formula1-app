import { renderShell } from "./shell";

/** The personal driver view's HTML shell (`/me`); `client/me` renders it from `/api/me`. */
export function renderPersonalView(): string {
  return renderShell({ title: "F1 My Race", script: "me" });
}
