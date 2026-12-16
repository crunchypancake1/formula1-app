import { describe, expect, it } from "vitest";
import { identity } from "./identity";

const base = { team: "MCLAREN_26", driver: "Norris", position: "P2", raceNumber: 4, teamName: "McLaren", stats: ["<div>stat</div>"] };

describe("identity", () => {
  it("introduces the driver inside a panel", () => {
    const html = identity(base);
    expect(html.startsWith('<section class="panel">')).toBe(true);
    expect(html).toContain("P2");
    expect(html).toContain("#4 · McLaren");
    expect(html).toContain("team-bar--lg");
    expect(html).toContain("<div>stat</div>");
  });

  it("flags a driver in the pits", () => {
    expect(identity({ ...base, inPits: true })).toContain("IN THE PITS");
    expect(identity(base)).not.toContain("IN THE PITS");
  });

  it("escapes the driver, position and team name", () => {
    expect(identity({ ...base, driver: "<script>", position: "<script>", teamName: "<script>" })).not.toContain("<script>");
  });
});
