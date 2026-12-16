import { panel } from "../panel/panel";

export interface SkeletonProps {
  rows: number;
}

export function skeleton({ rows }: SkeletonProps): string {
  const placeholders = '<div class="skeleton__row"></div>'.repeat(rows);
  return `<div class="page"><div class="skeleton__header"></div><div class="layout">${panel({ body: placeholders })}</div></div>`;
}
