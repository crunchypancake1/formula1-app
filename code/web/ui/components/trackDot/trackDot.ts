import type { TrackStatusKind } from "../trackStatus/trackStatus";

export interface TrackDotProps {
  kind: TrackStatusKind;
}

export function trackDot({ kind }: TrackDotProps): string {
  return `<span class="track-dot track-dot--${kind}"></span>`;
}
