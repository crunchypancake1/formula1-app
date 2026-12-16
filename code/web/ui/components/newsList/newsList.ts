export interface NewsListProps {
  cards: readonly string[];
}

export function newsList({ cards }: NewsListProps): string {
  if (cards.length === 0) return '<p class="muted">No race reports yet.</p>';
  return `<ul class="news-list">${cards.join("")}</ul>`;
}
