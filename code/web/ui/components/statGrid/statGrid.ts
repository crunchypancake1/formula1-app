export interface StatGridProps {
  stats: readonly string[];
}

export function statGrid({ stats }: StatGridProps): string {
  return `<div class="stat-grid">${stats.join("")}</div>`;
}
