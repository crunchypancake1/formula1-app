import { describe, expect, it } from "vitest";
import type { FeedIcon } from "../../../shared/feed";
import { flagIcon } from "./flagIcon";

const ICONS: FeedIcon[] = ["flag-bw", "flag-black", "flag-red", "flag-yellow", "flag-chequered", "board-sc", "board-vsc", "lights", "boost", "stopwatch"];

describe("flagIcon", () => {
  it("draws every icon as a decorative svg without raw colours", () => {
    for (const icon of ICONS) {
      const svg = flagIcon({ icon });
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|hsl/i);
    }
  });

  it("renders nothing for none", () => {
    expect(flagIcon({ icon: "none" })).toBe("");
  });

  it("ignores a hostile icon name", () => {
    expect(flagIcon({ icon: "<script>" as FeedIcon })).not.toContain("<script>");
  });
});
