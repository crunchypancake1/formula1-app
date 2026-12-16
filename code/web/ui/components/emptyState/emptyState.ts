import { escapeHtml } from "../../escape";

const CLOCK =
  '<svg class="empty-state__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

export interface EmptyStateProps {
  heading: string;
  message: string;
  icon?: "clock";
  actions?: readonly string[];
}

export function emptyState({ heading, message, icon, actions = [] }: EmptyStateProps): string {
  return (
    `<div class="empty-state">${icon === "clock" ? CLOCK : ""}` +
    `<h1 class="empty-state__heading">${escapeHtml(heading)}</h1>` +
    `<p class="empty-state__message">${escapeHtml(message)}</p>${actions.join("")}</div>`
  );
}
