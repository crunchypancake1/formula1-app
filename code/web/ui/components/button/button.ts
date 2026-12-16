import { dataAttributes } from "../../attributes";
import { escapeHtml } from "../../escape";

export type ButtonVariant = "default" | "ghost" | "plain";
export type ButtonSize = "regular" | "compact" | "small";

export interface ButtonStyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
}

export interface ButtonProps extends ButtonStyleProps {
  label: string;
  data?: Readonly<Record<string, string>>;
}

export function buttonClass({ variant = "default", size = "regular", block = false }: ButtonStyleProps): string {
  const classes = ["button"];
  if (variant !== "default") classes.push(`button--${variant}`);
  if (size !== "regular") classes.push(`button--${size}`);
  if (block) classes.push("button--block");
  return classes.join(" ");
}

export function button({ label, data, ...style }: ButtonProps): string {
  return `<button type="button" class="${buttonClass(style)}"${dataAttributes(data)}>${escapeHtml(label)}</button>`;
}
