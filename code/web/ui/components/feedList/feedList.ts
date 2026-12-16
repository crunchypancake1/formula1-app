export interface FeedListProps {
  items: readonly string[];
}

export function feedList({ items }: FeedListProps): string {
  return `<ul class="feed-list">${items.join("")}</ul>`;
}
