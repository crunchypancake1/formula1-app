import type { FeedItem } from "../../shared/feed";
import { button, feedItem, feedList, filterPills, mutedText, panelHead, type FeedItemProps } from "../../ui/components";
import { formatClock } from "../shared/format";

export type FeedFilter = "all" | "stewarding" | "race-control";

export const FEED_COLLAPSED = 8;

export function filterFeed(items: readonly FeedItem[], filter: FeedFilter): FeedItem[] {
  return filter === "all" ? [...items] : items.filter((i) => i.group === filter);
}

/** `L11` when the lap is known, otherwise the session clock. */
export function feedWhen(item: Pick<FeedItem, "lap" | "sessionTime">): string {
  return item.lap != null && item.lap > 0 ? `L${item.lap}` : formatClock(item.sessionTime);
}

function itemProps(item: FeedItem): FeedItemProps {
  return { when: feedWhen(item), icon: item.icon, driver: item.driver, headline: item.headline, detail: item.detail, chip: item.chip };
}

const FILTERS: { value: FeedFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "stewarding", label: "Stewarding" },
  { value: "race-control", label: "Race control" },
];

export function feedHtml(items: readonly FeedItem[], filter: FeedFilter, expanded: boolean): string {
  const shown = filterFeed(items, filter);
  const visible = expanded ? shown : shown.slice(0, FEED_COLLAPSED);
  const head = panelHead({ title: "Race Director", aside: filterPills({ options: FILTERS, selected: filter }) });
  const body = visible.length ? feedList({ items: visible.map((i) => feedItem(itemProps(i))) }) : mutedText({ text: "No events yet." });
  const more =
    shown.length > FEED_COLLAPSED
      ? button({ label: expanded ? "Show fewer" : `Show all (${shown.length})`, variant: "ghost", block: true, data: { "toggle-feed": "" } })
      : "";
  return head + body + more;
}
