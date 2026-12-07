import type { FeedItem } from "../../shared/feed";
import { escapeHtml, formatClock } from "../shared/format";
import { feedIconHtml } from "../shared/icons";
import { teamTextColor } from "../shared/teams";

export type FeedFilter = "all" | "stewarding" | "race-control";

export const FEED_COLLAPSED = 8;

export function filterFeed(items: readonly FeedItem[], filter: FeedFilter): FeedItem[] {
  return filter === "all" ? [...items] : items.filter((i) => i.group === filter);
}

/** `L11` when the lap is known, otherwise the session clock. */
export function feedWhen(item: Pick<FeedItem, "lap" | "sessionTime">): string {
  return item.lap != null && item.lap > 0 ? `L${item.lap}` : formatClock(item.sessionTime);
}

function itemHtml(item: FeedItem): string {
  const driver = item.driver
    ? `<b class="f-driver" style="color:${teamTextColor(item.driver.team)}">${escapeHtml(item.driver.name)}</b> `
    : "";
  const detail = item.detail ? ` <small class="f-detail">${escapeHtml(item.detail)}</small>` : "";
  const chip = item.chip ? `<span class="chip ${item.chip.tone}">${escapeHtml(item.chip.label)}</span>` : "";
  return (
    `<li class="feed-item ${item.group}">` +
    `<span class="f-when mono">${escapeHtml(feedWhen(item))}</span>` +
    `<span class="f-icon">${feedIconHtml(item.icon)}</span>` +
    `<span class="f-body">${driver}<span class="f-head">${escapeHtml(item.headline)}</span>${detail}</span>` +
    chip +
    `</li>`
  );
}

const FILTERS: { id: FeedFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "stewarding", label: "Stewarding" },
  { id: "race-control", label: "Race control" },
];

export function feedHtml(items: readonly FeedItem[], filter: FeedFilter, expanded: boolean): string {
  const shown = filterFeed(items, filter);
  const visible = expanded ? shown : shown.slice(0, FEED_COLLAPSED);
  const chips = FILTERS.map(
    (f) => `<button type="button" class="filter${f.id === filter ? " on" : ""}" data-filter="${f.id}" aria-pressed="${f.id === filter}">${f.label}</button>`
  ).join("");
  const body = visible.length
    ? `<ul class="feed-list">${visible.map(itemHtml).join("")}</ul>`
    : `<p class="muted">No events yet.</p>`;
  const more =
    shown.length > FEED_COLLAPSED
      ? `<button type="button" class="show-all" data-toggle-feed>${expanded ? "Show fewer" : `Show all (${shown.length})`}</button>`
      : "";
  return `<div class="panel-head"><h2>Race Director</h2><div class="filters">${chips}</div></div>${body}${more}`;
}
