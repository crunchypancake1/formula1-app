import { escapeHtml } from "../../escape";

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterPillsProps {
  options: readonly FilterOption[];
  selected: string;
}

export function filterPills({ options, selected }: FilterPillsProps): string {
  const pills = options
    .map((option) => {
      const on = option.value === selected;
      const modifier = on ? " filter-pills__pill--on" : "";
      return `<button type="button" class="filter-pills__pill${modifier}" data-filter="${escapeHtml(option.value)}" aria-pressed="${on}">${escapeHtml(option.label)}</button>`;
    })
    .join("");
  return `<div class="filter-pills">${pills}</div>`;
}
