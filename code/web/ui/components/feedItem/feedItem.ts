import type { FeedIcon } from "../../../shared/feed";
import { escapeHtml } from "../../escape";
import { teamTextColor } from "../../teams";
import { chip, type ChipProps } from "../chip/chip";
import { flagIcon } from "../flagIcon/flagIcon";

export interface FeedItemProps {
  when: string;
  icon: FeedIcon;
  driver?: { name: string; team: string } | null;
  headline: string;
  detail?: string | null;
  chip?: ChipProps | null;
}

export function feedItem(props: FeedItemProps): string {
  const driver = props.driver
    ? `<b class="feed-item__driver" style="--team-text: ${teamTextColor(props.driver.team)}">${escapeHtml(props.driver.name)}</b> `
    : "";
  const detail = props.detail ? ` <small class="feed-item__detail">${escapeHtml(props.detail)}</small>` : "";
  return (
    `<li class="feed-item">` +
    `<span class="feed-item__when mono">${escapeHtml(props.when)}</span>` +
    `<span class="feed-item__icon">${flagIcon({ icon: props.icon })}</span>` +
    `<span class="feed-item__body">${driver}<span>${escapeHtml(props.headline)}</span>${detail}</span>` +
    `${props.chip ? `<span class="feed-item__chip">${chip(props.chip)}</span>` : ""}</li>`
  );
}
