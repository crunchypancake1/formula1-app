import { escapeHtml } from "../../escape";
import { buttonClass, type ButtonStyleProps } from "../button/button";

export interface ButtonLinkProps extends ButtonStyleProps {
  href: string;
  label: string;
}

export function buttonLink({ href, label, ...style }: ButtonLinkProps): string {
  return `<a class="${buttonClass(style)}" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
}
