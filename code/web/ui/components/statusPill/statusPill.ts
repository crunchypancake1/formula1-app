import type { StatusKind } from "../../../shared/board";
import { chip, type ChipTone } from "../chip/chip";

const TONES: Readonly<Record<StatusKind, ChipTone>> = {
  dnf: "grey",
  pit: "blue",
  penalty: "amber",
  overtake: "green",
  push: "green",
  outlap: "grey",
  inlap: "grey",
};

export interface StatusPillProps {
  kind: StatusKind;
  label: string;
}

export function statusPill({ kind, label }: StatusPillProps): string {
  return chip({ tone: TONES[kind], label });
}
