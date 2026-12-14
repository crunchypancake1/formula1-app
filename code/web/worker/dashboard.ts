import { renderShell } from "./shell";

/** The live dashboard's HTML shell; `client/dashboard` renders everything from `/api/live`. */
export function renderDashboard(): string {
  return renderShell({ title: "F1 Live Dashboard", script: "dashboard" });
}
