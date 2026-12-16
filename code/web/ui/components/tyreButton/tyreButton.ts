import { escapeHtml } from "../../escape";
import { tyre, type TyreCompound } from "../tyre/tyre";

export interface TyreButtonProps {
  compound: TyreCompound;
  tip: string;
}

export function tyreButton({ compound, tip }: TyreButtonProps): string {
  const text = escapeHtml(tip);
  return `<button type="button" class="tyre-button" data-tip="${text}" aria-label="${text}">${tyre({ compound })}</button>`;
}
