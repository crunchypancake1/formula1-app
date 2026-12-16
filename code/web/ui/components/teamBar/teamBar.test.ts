import { describe, expect, it } from "vitest";
import { FALLBACK_TEAM_COLOR } from "../../teams";
import { teamBar } from "./teamBar";

describe("teamBar", () => {
  it("sets the livery colour as a custom property", () => {
    expect(teamBar({ team: "FERRARI" })).toBe('<span class="team-bar" style="--team: #e8002d"></span>');
    expect(teamBar({ team: "MCLAREN_26", size: "lg" })).toContain("team-bar--lg");
  });

  it("falls back for an unknown team", () => {
    expect(teamBar({ team: "NEW_TEAM" })).toContain(FALLBACK_TEAM_COLOR);
  });

  it("never lets a team string reach the markup", () => {
    expect(teamBar({ team: "<script>" })).not.toContain("<script>");
  });
});
