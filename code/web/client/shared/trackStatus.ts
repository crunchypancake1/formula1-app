import type { TimelineInfo } from "../../shared/api";
import type { FeedItem } from "../../shared/feed";
import type { TrackStatusKind } from "../../ui/components";

export type { TrackStatusKind };

export interface TrackStatus {
  kind: TrackStatusKind;
  label: string;
  /** Marshal zone indexes under yellow. */
  yellowZones: number[];
}

/**
 * The race-wide status bar: red when the newest flag-or-safety-car event is a
 * red flag, SC/VSC from the timeline, yellow when any marshal zone is yellow.
 */
export function trackStatus(timeline: TimelineInfo | null | undefined, feed: readonly FeedItem[] = []): TrackStatus {
  const yellowZones = (timeline?.marshal_zone_flags ?? []).flatMap((f, i) => (f === "YELLOW" ? [i] : []));

  const latestFlag = feed.find((i) => i.kind === "flag" || i.kind === "safety-car" || i.kind === "lights");
  if (latestFlag?.icon === "flag-red") return { kind: "red", label: "RED FLAG", yellowZones };

  switch (timeline?.safety_car_status) {
    case "FULL":
      return { kind: "sc", label: "SAFETY CAR", yellowZones };
    case "VIRTUAL":
      return { kind: "vsc", label: "VIRTUAL SAFETY CAR", yellowZones };
    default:
      break;
  }

  if (yellowZones.length > 0) {
    const shown = yellowZones.slice(0, 2).map((z) => z + 1).join(", ");
    const more = yellowZones.length > 2 ? ` +${yellowZones.length - 2}` : "";
    return { kind: "yellow", label: `YELLOW IN SECTOR ${shown}${more}`, yellowZones };
  }
  return { kind: "green", label: "GREEN", yellowZones };
}
