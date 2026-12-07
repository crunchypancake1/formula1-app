import { describe, it, expect } from "vitest";
import type { TyreSetInfo } from "../../shared/api";
import {
  displayEnum,
  formatClock,
  formatGap,
  formatLapTime,
  formatLapsDown,
  formatRaceTime,
  segmentLabel,
} from "../../client/shared/format";
import { contrastRatio, PANEL_BG, teamBase, TEAM_COLORS, teamTextColor, textSafe } from "../../client/shared/teams";
import { groupTyreSets, tyreLetter, tyreTip } from "../../client/shared/tyres";
import { trackStatus } from "../../client/shared/trackStatus";
import type { FeedItem } from "../../shared/feed";

describe("format", () => {
  it("formats lap times, gaps and clocks", () => {
    expect(formatLapTime(83456)).toBe("1:23.456");
    expect(formatLapTime(null)).toBe("—");
    expect(formatGap(412)).toBe("+0.412");
    expect(formatGap(0)).toBe("—");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(75)).toBe("1:15");
    expect(formatRaceTime(5525.123)).toBe("1:32:05.123");
    expect(formatLapsDown(1)).toBe("+1 LAP");
    expect(formatLapsDown(3)).toBe("+3 LAPS");
  });

  it("humanizes enums and degrades unknown ones", () => {
    expect(displayEnum("TERMINAL_DAMAGE")).toBe("Terminal Damage");
    expect(displayEnum("UNKNOWN_12")).toBe("Unknown (12)");
  });

  it("labels qualifying segments", () => {
    expect(segmentLabel("QUALIFYING_2")).toBe("Q2");
    expect(segmentLabel("RACE")).toBeNull();
  });
});

describe("team colours", () => {
  it("lightens every team colour until it reads on the panel background", () => {
    for (const hex of Object.values(TEAM_COLORS)) {
      expect(contrastRatio(textSafe(hex), PANEL_BG)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("leaves a colour that already reads alone", () => {
    expect(textSafe("#27f4d2")).toBe("#27f4d2");
  });

  it("strips the model year from a team name", () => {
    expect(teamBase("MCLAREN_26")).toBe("MCLAREN");
    expect(teamTextColor("AUDI_26")).not.toBe(TEAM_COLORS.AUDI);
  });
});

function set(over: Partial<TyreSetInfo>): TyreSetInfo {
  return {
    set_index: 0,
    visual_compound: "SOFT",
    actual_compound: "C3",
    wear: 0,
    life_span: 40,
    usable_life: 40,
    lap_delta_time_ms: 0,
    fitted: false,
    lap_number: 10,
    ...over,
  };
}

describe("groupTyreSets", () => {
  it("puts the fitted set first on its own row and collapses identical new sets", () => {
    const groups = groupTyreSets([
      set({ set_index: 1, visual_compound: "WET" }),
      set({ set_index: 2, visual_compound: "WET" }),
      set({ set_index: 3, visual_compound: "WET" }),
      set({ set_index: 0, visual_compound: "MEDIUM", fitted: true, wear: 20, life_span: 20 }),
      set({ set_index: 4, visual_compound: "SOFT" }),
    ]);

    expect(groups.map((g) => [g.visual_compound, g.count, g.fitted])).toEqual([
      ["MEDIUM", 1, true],
      ["SOFT", 1, false],
      ["WET", 3, false],
    ]);
  });

  it("keeps used sets individual and orders them by compound then wear", () => {
    const groups = groupTyreSets([
      set({ set_index: 1, visual_compound: "HARD", wear: 30, life_span: 10 }),
      set({ set_index: 2, visual_compound: "SOFT", wear: 50, life_span: 5 }),
      set({ set_index: 3, visual_compound: "SOFT", wear: 20, life_span: 15 }),
    ]);

    expect(groups.map((g) => [g.visual_compound, g.wear])).toEqual([
      ["SOFT", 20],
      ["SOFT", 50],
      ["HARD", 30],
    ]);
  });

  it("describes a tyre for the tip", () => {
    expect(tyreTip("MEDIUM", 10, 1)).toBe("Medium · 10 laps · 1 stop");
    expect(tyreTip("SOFT", 1, 0)).toBe("Soft · 1 lap · 0 stops");
    expect(tyreLetter("INTER")).toBe("I");
  });
});

function feedItem(over: Partial<FeedItem>): FeedItem {
  return {
    frame: 1, sessionTime: 1, lap: null, group: "race-control", kind: "flag", icon: "none",
    driver: null, headline: "x", detail: null, chip: null, ...over,
  };
}

describe("trackStatus", () => {
  it("is green with no flags", () => {
    expect(trackStatus(null).kind).toBe("green");
  });

  it("reports SC and VSC from the timeline", () => {
    expect(trackStatus({ safety_car_status: "FULL" } as never).kind).toBe("sc");
    expect(trackStatus({ safety_car_status: "VIRTUAL" } as never).kind).toBe("vsc");
  });

  it("lists the yellow sectors", () => {
    const s = trackStatus({ safety_car_status: "NONE", marshal_zone_flags: ["NONE", "NONE", "YELLOW", "GREEN", "YELLOW"] } as never);

    expect(s.kind).toBe("yellow");
    expect(s.yellowZones).toEqual([2, 4]);
    expect(s.label).toBe("YELLOW IN SECTOR 3, 5");
  });

  it("is red while the newest flag event is a red flag", () => {
    const red = feedItem({ kind: "flag", icon: "flag-red" });
    const restart = feedItem({ kind: "lights", icon: "lights" });

    expect(trackStatus(null, [red]).kind).toBe("red");
    expect(trackStatus(null, [restart, red]).kind).toBe("green");
  });
});
