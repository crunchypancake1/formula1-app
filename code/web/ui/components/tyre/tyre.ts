export type TyreCompound = "soft" | "medium" | "hard" | "inter" | "wet" | "unknown";

const LETTERS: Readonly<Record<TyreCompound, string>> = {
  soft: "S",
  medium: "M",
  hard: "H",
  inter: "I",
  wet: "W",
  unknown: "?",
};

export function tyreCompound(visual: string | null | undefined): TyreCompound {
  switch (visual) {
    case "SOFT":
      return "soft";
    case "MEDIUM":
      return "medium";
    case "HARD":
      return "hard";
    case "INTER":
      return "inter";
    case "WET":
      return "wet";
    default:
      return "unknown";
  }
}

export interface TyreProps {
  compound: TyreCompound;
}

export function tyre({ compound }: TyreProps): string {
  return `<span class="tyre tyre--${compound}">${LETTERS[compound]}</span>`;
}
