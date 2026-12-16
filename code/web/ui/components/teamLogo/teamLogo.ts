import { teamSlug } from "../../teams";

export interface TeamLogoProps {
  team: string | null | undefined;
  size?: "md" | "lg";
}

/** An unknown team (a game patch adding one before its logo ships) renders no image rather than a broken one. */
export function teamLogo({ team, size = "md" }: TeamLogoProps): string {
  const slug = teamSlug(team);
  if (!slug) return "";
  const modifier = size === "lg" ? " team-logo--lg" : "";
  return `<img class="team-logo${modifier}" src="/images/team-logos/${slug}.png" loading="lazy" alt="" onerror="this.style.display='none'">`;
}
