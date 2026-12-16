import { describe, expect, it } from "vitest";
import { battle, battleRow } from "./battle";

describe("battle", () => {
  it("shows a rival with a gap and trend", () => {
    const html = battleRow({ team: "FERRARI", driver: "Leclerc", gap: "+0.512", trend: "↘", close: true });
    expect(html).toContain("battle__row--close");
    expect(html).toContain("battle__gap--close");
    expect(html).toContain("+0.512");
    expect(html).toContain("↘");
  });

  it("shows the viewer with a boost pill and no gap", () => {
    const html = battleRow({ team: "MCLAREN_26", driver: "Norris", you: true, boost: true });
    expect(html).toContain("battle__row--you");
    expect(html).toContain("(you)");
    expect(html).toContain("BOOST");
    expect(html).not.toContain("battle__gap");
  });

  it("wraps rows", () => {
    expect(battle({ rows: ["<div>x</div>"] })).toBe('<div class="battle"><div>x</div></div>');
  });

  it("escapes names, gaps and trends", () => {
    expect(battleRow({ team: "x", driver: "<script>", gap: "<script>", trend: "<script>" })).not.toContain("<script>");
    expect(battleRow({ team: "x", driver: "<script>", you: true })).not.toContain("<script>");
  });
});
