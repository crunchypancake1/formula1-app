import { teamColor } from "../../teams";

export interface TeamBarProps {
  team: string | null | undefined;
  size?: "md" | "lg";
}

export function teamBar({ team, size = "md" }: TeamBarProps): string {
  const modifier = size === "lg" ? " team-bar--lg" : "";
  return `<span class="team-bar${modifier}" style="--team: ${teamColor(team)}"></span>`;
}
