import type { FeedIcon } from "../../../shared/feed";

const POLE = '<path d="M5 21V3" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>';

const CHEQUERS = Array.from({ length: 12 }, (_, i) => {
  const col = i % 4;
  const row = Math.floor(i / 4);
  return (col + row) % 2 === 0
    ? `<rect class="flag-icon__ink" x="${6 + col * 3.5}" y="${4 + row * (10 / 3)}" width="3.5" height="${10 / 3}"/>`
    : "";
}).join("");

function svg(inner: string, modifier = ""): string {
  return `<svg class="flag-icon${modifier}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
}

function flag(field: string): string {
  return svg(`${POLE}${field}`);
}

function board(label: string, fontSize: number): string {
  return svg(
    `<rect class="flag-icon__yellow" x="2" y="5" width="20" height="14" rx="2"/><text class="flag-icon__ink flag-icon__text" x="12" y="15.5" text-anchor="middle" font-size="${fontSize}">${label}</text>`
  );
}

const ICONS: Readonly<Record<Exclude<FeedIcon, "none">, string>> = {
  "flag-bw": flag(
    '<rect class="flag-icon__white" x="6" y="4" width="14" height="10"/><polygon class="flag-icon__ink" points="6,4 6,14 20,14"/><rect class="flag-icon__edge" x="6" y="4" width="14" height="10"/>'
  ),
  "flag-black": flag('<rect class="flag-icon__ink flag-icon__edge-light" x="6" y="4" width="14" height="10"/>'),
  "flag-red": flag('<rect class="flag-icon__red" x="6" y="4" width="14" height="10"/>'),
  "flag-yellow": flag('<rect class="flag-icon__yellow" x="6" y="4" width="14" height="10"/>'),
  "flag-chequered": flag(`<rect class="flag-icon__white" x="6" y="4" width="14" height="10"/>${CHEQUERS}`),
  "board-sc": board("SC", 9),
  "board-vsc": board("VSC", 8),
  lights: svg(
    '<g class="flag-icon__red"><circle cx="3.5" cy="12" r="2"/><circle cx="8.25" cy="12" r="2"/><circle cx="13" cy="12" r="2"/><circle cx="17.75" cy="12" r="2"/><circle cx="22.5" cy="12" r="1.5"/></g>'
  ),
  boost: svg('<path d="M4 12h13"/><path d="M13 6l6 6-6 6"/>', " flag-icon--boost"),
  stopwatch: svg('<circle cx="12" cy="13" r="7"/><path d="M12 13V9M9 3h6"/>', " flag-icon--stopwatch"),
};

export interface FlagIconProps {
  icon: FeedIcon;
}

export function flagIcon({ icon }: FlagIconProps): string {
  return icon === "none" ? "" : (ICONS[icon] ?? "");
}
