import { escapeHtml } from "../../escape";

export interface TyreWearCorner {
  label: string;
  wear: number | null;
}

export interface TyreWearProps {
  corners: readonly TyreWearCorner[];
}

function corner({ label, wear }: TyreWearCorner): string {
  const known = wear !== null;
  const style = known ? ` style="--wear: ${Math.min(100, Math.max(0, wear))}"` : "";
  const modifier = known ? "" : " tyre-wear__corner--unknown";
  return (
    `<div class="tyre-wear__corner${modifier}"${style}><span class="tyre-wear__label">${escapeHtml(label)}</span>` +
    `<span class="mono">${known ? `${wear.toFixed(1)}%` : "—"}</span></div>`
  );
}

export function tyreWear({ corners }: TyreWearProps): string {
  return `<div class="tyre-wear">${corners.map(corner).join("")}</div>`;
}
