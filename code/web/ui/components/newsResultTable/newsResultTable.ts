import { escapeHtml } from "../../escape";

export interface NewsResultRow {
  position: string;
  driver: string;
  team: string;
  grid: string;
  time: string;
  bestLap: string;
  points: string;
}

export interface NewsResultTableProps {
  rows: readonly NewsResultRow[];
}

function resultRow(row: NewsResultRow): string {
  const num = (text: string) => `<td class="news-result-table__num">${escapeHtml(text)}</td>`;
  return (
    `<tr>${num(row.position)}<td>${escapeHtml(row.driver)}<span class="news-result-table__team"> ${escapeHtml(row.team)}</span></td>` +
    `${num(row.grid)}${num(row.time)}${num(row.bestLap)}${num(row.points)}</tr>`
  );
}

export function newsResultTable({ rows }: NewsResultTableProps): string {
  return (
    `<section class="news-result-table"><h2 class="news-result-table__heading">Result</h2>` +
    `<div class="news-result-table__scroll" role="region" aria-label="Race result" tabindex="0"><table class="news-result-table__table">` +
    `<thead><tr><th>Pos</th><th>Driver</th><th>Grid</th><th>Time / gap</th><th>Best lap</th><th>Pts</th></tr></thead>` +
    `<tbody>${rows.map(resultRow).join("")}</tbody></table></div></section>`
  );
}
