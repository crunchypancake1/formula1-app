import { escapeHtml } from "../../escape";
import { panel } from "../panel/panel";
import { statusPill } from "../statusPill/statusPill";
import { teamBar } from "../teamBar/teamBar";
import { teamLogo } from "../teamLogo/teamLogo";

export interface IdentityProps {
  team: string;
  driver: string;
  position: string;
  raceNumber: number;
  teamName: string;
  inPits?: boolean;
  stats: readonly string[];
}

export function identity({ team, driver, position, raceNumber, teamName, inPits = false, stats }: IdentityProps): string {
  const pit = inPits ? ` · ${statusPill({ kind: "pit", label: "IN THE PITS" })}` : "";
  const body =
    `<div class="identity"><div class="identity__main">${teamBar({ team, size: "lg" })}${teamLogo({ team, size: "lg" })}` +
    `<div><div class="identity__name"><span class="mono">${escapeHtml(position)}</span> · ${escapeHtml(driver)}</div>` +
    `<div class="identity__sub">#${raceNumber} · ${escapeHtml(teamName)}${pit}</div></div></div>` +
    `<div class="identity__stats">${stats.join("")}</div></div>`;
  return panel({ body });
}
