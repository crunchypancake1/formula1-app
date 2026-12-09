import type { LiveResponse } from "../../shared/api";
import { escapeHtml, displayEnum } from "../shared/format";
import { trackStatus, type TrackStatus } from "../shared/trackStatus";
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
  const badge = ended
    ? `<span class="badge finished">FINISHED</span>`
    : `<span class="badge live"><span class="dot"></span>LIVE</span>`;
  const big = ended
    ? ""
    : hero.value !== null
      ? `<div class="hero"><div class="hero-value mono">${escapeHtml(hero.value)}</div><div class="hero-label">${hero.label}</div></div>`
      : tl && tl.session_time_left != null
        ? `<div class="hero"><div class="hero-value mono" data-clock>—</div><div class="hero-label">${hero.label}${hero.sub ? ` · ${escapeHtml(hero.sub)}` : ""}</div></div>`
        : "";
  const weather = tl
    ? `<div class="weather">${WEATHER_ICON[tl.weather_state] ?? ""} ${displayEnum(tl.weather_state)} · Track ${tl.weather_track_temp}° · Air ${tl.weather_air_temp}°</div>`
    : "";
  const you = (data.you ? `<a class="your-race" href="/me">Your race →</a>` : "") + `<a class="your-race" href="/news">News</a>`;

  return (
    `<div class="header-main">${badge}<div><h1>${escapeHtml(displayEnum(s.session_type))}</h1>` +
    `<div class="track-line">${escapeHtml(trackLabel)}</div></div></div>` +
    `<div class="header-side">${big}${you}</div>${weather}`
  );
}

export function trackStatusHtml(status: TrackStatus): string {
  return `<div class="trackstatus ${status.kind}" role="status">${status.label}</div>`;
}

export function statusFor(data: LiveResponse): TrackStatus {
  return trackStatus(data.timeline, data.feed);
}

/** The compact bar that sticks to the top once the header has scrolled away. */
export function stickyHtml(data: LiveResponse, status: TrackStatus): string {
  const hero = heroFor(data.kind!, data.session!, data.timeline, data.currentLap ?? null, data.cutoff ?? null);
  const stat = hero.value !== null ? `<span class="mono">LAP ${escapeHtml(hero.value)}</span>` : `<span class="mono" data-clock>—</span>`;
  const you = data.you ? `<a class="your-race" href="/me">Your race →</a>` : "";
  return `<span class="sticky-dot ${status.kind}"></span><span class="sticky-label">${status.label}</span>${data.state === "ended" ? "" : stat}${you}`;
}
