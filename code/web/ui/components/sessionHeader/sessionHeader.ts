import { escapeHtml } from "../../escape";
import { badge } from "../badge/badge";
import { buttonLink } from "../buttonLink/buttonLink";
import { stat } from "../stat/stat";

export interface SessionHeaderFrameProps {
  id: string;
}

export function sessionHeaderFrame({ id }: SessionHeaderFrameProps): string {
  return `<header id="${escapeHtml(id)}" class="session-header"></header>`;
}

export interface SessionHeaderProps {
  ended: boolean;
  title: string;
  track: string;
  readout: { value: string; label: string; clock?: boolean } | null;
  weather: string | null;
  yourRace: boolean;
}

export function sessionHeader({ ended, title, track, readout, weather, yourRace }: SessionHeaderProps): string {
  const links =
    `<span class="session-header__links">` +
    (yourRace ? buttonLink({ href: "/me", label: "Your race →", size: "compact" }) : "") +
    buttonLink({ href: "/news", label: "News", size: "compact" }) +
    `</span>`;
  const hero = readout ? stat({ ...readout, size: "lg" }) : "";
  return (
    `<div class="session-header__main">${badge({ kind: ended ? "finished" : "live" })}<div>` +
    `<h1 class="session-header__title">${escapeHtml(title)}</h1><div class="session-header__track">${escapeHtml(track)}</div></div></div>` +
    `<div class="session-header__side">${hero}${links}</div>` +
    (weather ? `<div class="session-header__weather">${escapeHtml(weather)}</div>` : "")
  );
}
