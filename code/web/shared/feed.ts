export type FeedGroup = "stewarding" | "race-control";

export type FeedKind =
  | "flag"
  | "lights"
  | "drs"
  | "safety-car"
  | "penalty"
  | "retirement"
  | "fastest-lap";

export type FeedIcon =
  | "none"
  | "flag-bw"
  | "flag-black"
  | "flag-red"
  | "flag-yellow"
  | "flag-chequered"
  | "board-sc"
  | "board-vsc"
  | "lights"
  | "boost"
  | "stopwatch";

/** Severity colour of a chip: grey for information, amber for time, red for a serve-in-pit or exclusion, green for boost, purple for fastest. */
export type ChipTone = "grey" | "amber" | "red" | "green" | "purple" | "yellow";

export interface FeedChip {
  label: string;
  tone: ChipTone;
}

export interface FeedItem {
  frame: number;
  sessionTime: number;
  lap: number | null;
  group: FeedGroup;
  kind: FeedKind;
  icon: FeedIcon;
  driver: { name: string; team: string } | null;
  headline: string;
  detail: string | null;
  chip: FeedChip | null;
}
