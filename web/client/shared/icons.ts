import type { FeedIcon } from "../../shared/feed";

const POLE = '<path d="M5 21V3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';

const CHEQUERS = Array.from({ length: 12 }, (_, i) => {
  const col = i % 4;
  const row = Math.floor(i / 4);
  return (col + row) % 2 === 0 ? `<rect x="${6 + col * 3.5}" y="${4 + row * (10 / 3)}" width="3.5" height="${10 / 3}" fill="#111"/>` : "";
}).join("");

/** Real flag glyphs: a pole plus a rectangular flag, drawn as SVG. */
export const FLAG_ICONS: Record<Exclude<FeedIcon, "none">, string> = {
  "flag-bw": `<svg viewBox="0 0 24 24" aria-hidden="true">${POLE}<rect x="6" y="4" width="14" height="10" fill="#fff"/><polygon points="6,4 6,14 20,14" fill="#111"/><rect x="6" y="4" width="14" height="10" fill="none" stroke="#777" stroke-width="0.8"/></svg>`,
  "flag-black": `<svg viewBox="0 0 24 24" aria-hidden="true">${POLE}<rect x="6" y="4" width="14" height="10" fill="#111" stroke="#aaa" stroke-width="1"/></svg>`,
  "flag-red": `<svg viewBox="0 0 24 24" aria-hidden="true">${POLE}<rect x="6" y="4" width="14" height="10" fill="#e10600"/></svg>`,
  "flag-yellow": `<svg viewBox="0 0 24 24" aria-hidden="true">${POLE}<rect x="6" y="4" width="14" height="10" fill="#f5c518"/></svg>`,
  "flag-chequered": `<svg viewBox="0 0 24 24" aria-hidden="true">${POLE}<rect x="6" y="4" width="14" height="10" fill="#fff"/>${CHEQUERS}</svg>`,
  "board-sc": `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2" fill="#f5c518"/><text x="12" y="15.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="9" fill="#111">SC</text></svg>`,
  "board-vsc": `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2" fill="#f5c518"/><text x="12" y="15.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="8" fill="#111">VSC</text></svg>`,
  lights: `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="#e10600"><circle cx="3.5" cy="12" r="2"/><circle cx="8.25" cy="12" r="2"/><circle cx="13" cy="12" r="2"/><circle cx="17.75" cy="12" r="2"/><circle cx="22.5" cy="12" r="1.5"/></g></svg>`,
  boost: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#2ecc71" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h13"/><path d="M13 6l6 6-6 6"/></svg>`,
  stopwatch: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#b833ff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="7"/><path d="M12 13V9M9 3h6"/></svg>`,
};

export function feedIconHtml(icon: FeedIcon): string {
  return icon === "none" ? "" : FLAG_ICONS[icon];
}
