import { escapeHtml } from "../../escape";

export interface BannerProps {
  heading: string;
  message: string;
  action?: string;
}

export function banner({ heading, message, action = "" }: BannerProps): string {
  return `<div class="banner"><h2 class="banner__heading">${escapeHtml(heading)}</h2><p class="muted">${escapeHtml(message)}</p>${action}</div>`;
}
