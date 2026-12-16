export interface BadgeProps {
  kind: "live" | "finished";
}

export function badge({ kind }: BadgeProps): string {
  return kind === "live"
    ? '<span class="badge badge--live"><span class="badge__dot"></span>LIVE</span>'
    : '<span class="badge badge--finished">FINISHED</span>';
}
