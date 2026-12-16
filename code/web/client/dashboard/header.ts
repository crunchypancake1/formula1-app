import type { LiveResponse } from "../../shared/api";
import { sessionHeader, stickyBar, trackStatus, type SessionHeaderProps, type StickyBarProps } from "../../ui/components";
import { displayEnum } from "../shared/format";
import { trackStatus as computeTrackStatus, type TrackStatus } from "../shared/trackStatus";
import { heroFor } from "./boardView";

const WEATHER_ICON: Record<string, string> = {
  CLEAR: "☀",
  LIGHT_CLOUD: "🌤",
  OVERCAST: "☁",
  LIGHT_RAIN: "🌦",
  HEAVY_RAIN: "🌧",
  STORM: "⛈",
};

export function headerHtml(data: LiveResponse): string {
  const s = data.session!;
  const t = data.track;
  const tl = data.timeline;
  const ended = data.state === "ended";
  const hero = heroFor(data.kind!, s, tl, data.currentLap ?? null, data.cutoff ?? null);

  const trackLabel = t ? `${t.display_name} — ${t.country}` : displayEnum(String(s.track_id));
  let readout: SessionHeaderProps["readout"] = null;
  if (!ended && hero.value !== null) readout = { value: hero.value, label: hero.label };
  else if (!ended && tl && tl.session_time_left != null) {
    readout = { value: "—", label: hero.sub ? `${hero.label} · ${hero.sub}` : hero.label, clock: true };
  }
  const weather = tl
    ? `${WEATHER_ICON[tl.weather_state] ?? ""} ${displayEnum(tl.weather_state)} · Track ${tl.weather_track_temp}° · Air ${tl.weather_air_temp}°`
    : null;

  return sessionHeader({ ended, title: displayEnum(s.session_type), track: trackLabel, readout, weather, yourRace: !!data.you });
}

export function trackStatusHtml(status: TrackStatus): string {
  return trackStatus(status);
}

export function statusFor(data: LiveResponse): TrackStatus {
  return computeTrackStatus(data.timeline, data.feed);
}

/** The compact bar that sticks to the top once the header has scrolled away. */
export function stickyHtml(data: LiveResponse, status: TrackStatus): string {
  const hero = heroFor(data.kind!, data.session!, data.timeline, data.currentLap ?? null, data.cutoff ?? null);
  let readout: StickyBarProps["readout"] = null;
  if (data.state !== "ended") readout = hero.value !== null ? { text: `LAP ${hero.value}` } : { text: "—", clock: true };
  return stickyBar({ kind: status.kind, label: status.label, readout, yourRace: !!data.you });
}
