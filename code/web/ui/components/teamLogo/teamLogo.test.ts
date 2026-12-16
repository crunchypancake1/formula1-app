import { describe, expect, it } from "vitest";
import { teamLogo } from "./teamLogo";

describe("teamLogo", () => {
  it("points at the team's logo, ignoring the season suffix", () => {
    expect(teamLogo({ team: "MCLAREN_26" })).toContain('src="/images/team-logos/mclaren.png"');
    expect(teamLogo({ team: "RED_BULL_RACING", size: "lg" })).toContain("team-logo--lg");
  });

  it("renders nothing for a team without a logo", () => {
    expect(teamLogo({ team: "NEW_TEAM" })).toBe("");
    expect(teamLogo({ team: null })).toBe("");
  });

  it("never lets a team string reach the markup", () => {
    expect(teamLogo({ team: '"><script>' })).toBe("");
  });
});
