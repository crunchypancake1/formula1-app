import { describe, it, expect } from "vitest";
import type { BoardRow } from "../../shared/board";
import type { ClassificationRow } from "../../shared/classification";
import {
  classificationGap,
  defaultGapMode,
  driverTip,
  gapCell,
  gapHeading,
  heroFor,
  lapTone,
  positionsGained,
  sessionFastest,
} from "../../client/dashboard/boardView";
import { feedWhen, filterFeed, feedHtml } from "../../client/dashboard/feed";
import type { FeedItem } from "../../shared/feed";

function row(over: Partial<BoardRow> = {}): BoardRow {
  return {
    user_id: 1, driver_name: "Driver", team_name: "FERRARI", team_display_name: "Ferrari", race_number: 16,
    position: 2, grid_position: 5, state: "running", status: null,
    gap_leader_ms: 3200, gap_ahead_ms: 800, laps_down: 0,
    current_lap_num: 4, current_lap_invalid: false, last_lap_time_ms: 90000, best_lap_time_ms: 89500,
    sector1_time_ms: null, sector2_time_ms: null,
    visual_tyre_compound: "MEDIUM", tyres_age_laps: 4, num_pit_stops: 1, penalties_seconds: 0, total_warnings: 2,
    overtake_active: false, pit_status: "NONE", result_status: "ACTIVE", driver_status: "ON_TRACK",
    retirement_reason: null, lap_distance: 100, speed: 200,
    ...over,
  };
}

describe("gapCell", () => {
  it("defaults to interval in races and to the gap to P1 otherwise", () => {
    expect(defaultGapMode("race")).toBe("interval");
    expect(defaultGapMode("qualifying")).toBe("leader");
    expect(gapHeading("race", "interval")).toBe("INTERVAL");
    expect(gapHeading("qualifying", "interval")).toBe("TO AHEAD");
  });

  it("switches between interval and leader gap, highlighting under a second", () => {
    expect(gapCell(row(), "race", "interval")).toEqual({ text: "+0.800", close: true });
    expect(gapCell(row(), "race", "leader")).toEqual({ text: "+3.200", close: false });
    expect(gapCell(row({ gap_ahead_ms: 1500 }), "race", "interval").close).toBe(false);
  });

  it("shows LEADER, +N LAP and DNF instead of seconds", () => {
    expect(gapCell(row({ position: 1 }), "race", "interval").text).toBe("LEADER");
    expect(gapCell(row({ laps_down: 1 }), "race", "interval").text).toBe("+1 LAP");
    expect(gapCell(row({ state: "out", position: null }), "race", "leader").text).toBe("DNF");
  });

  it("reads the qualifying gap from best laps", () => {
    expect(gapCell(row(), "qualifying", "leader").text).toBe("+3.200");
    expect(gapCell(row(), "qualifying", "interval").text).toBe("+0.800");
  });
});

describe("board details", () => {
  it("colours the last lap purple when it is the session's best and green for a personal best", () => {
    const board = [row({ user_id: 1, best_lap_time_ms: 89000, last_lap_time_ms: 89000 }), row({ user_id: 2, best_lap_time_ms: 90000, last_lap_time_ms: 90000 }), row({ user_id: 3, best_lap_time_ms: 88000, last_lap_time_ms: 91000 })];
    const fastest = sessionFastest(board);

    expect(fastest).toBe(88000);
    expect(lapTone(board[0], fastest)).toBe("personal-best");
    expect(lapTone(board[2], fastest)).toBeNull();
    expect(lapTone(row({ last_lap_time_ms: 88000, best_lap_time_ms: 88000 }), fastest)).toBe("session-best");
  });

  it("shows positions gained or lost against the grid", () => {
    expect(positionsGained({ grid_position: 5, position: 2 })).toEqual({ text: "▲3", tone: "up" });
    expect(positionsGained({ grid_position: 2, position: 5 })).toEqual({ text: "▼3", tone: "down" });
    expect(positionsGained({ grid_position: null, position: 2 }).text).toBe("");
  });

  it("puts race number, team, grid and warnings in the driver tip", () => {
    expect(driverTip(row(), "race")).toBe("#16 · Ferrari · P2 from P5 on the grid · 2 warnings");
    expect(driverTip(row(), "qualifying")).toBe("#16 · Ferrari · 2 warnings");
  });
});

describe("heroFor", () => {
  const session = { session_uid: "1", session_type: "QUALIFYING_2", track_id: 1, total_laps: 1 };

  it("leads a race with the lap count and a timed session with the clock", () => {
    expect(heroFor("race", { ...session, session_type: "RACE", total_laps: 58 }, null, 11, null).value).toBe("11 / 58");
    const q = heroFor("qualifying", session, null, 1, 10);
    expect(q.value).toBeNull();
    expect(q.sub).toBe("Q2 · Top 10 advance");
  });

  it("never shows 1 / 1 lap in qualifying", () => {
    expect(heroFor("qualifying", session, { total_laps: 1 } as never, 1, null).value).toBeNull();
  });
});

describe("classificationGap", () => {
  const c = (over: Partial<ClassificationRow>): ClassificationRow => ({
    user_id: 1, position: 1, driver_name: "d", team_name: "", race_number: 1, result_status: "FINISHED",
    num_laps: 10, grid_position: null, num_pit_stops: null, penalties_seconds: null, best_lap_time_ms: null,
    total_race_time: 5000, gap_to_leader_ms: null, ...over,
  });

  it("shows the winner's time, gaps, laps down and retirements", () => {
    const leader = c({});
    expect(classificationGap(leader, leader, "race")).toBe("1:23:20.000");
    expect(classificationGap(c({ position: 2, total_race_time: 5004.5 }), leader, "race")).toBe("+4.500");
    expect(classificationGap(c({ position: 3, num_laps: 9 }), leader, "race")).toBe("+1 LAP");
    expect(classificationGap(c({ position: 4, result_status: "RETIRED" }), leader, "race")).toBe("DNF");
    expect(classificationGap(c({ position: 5, result_status: "DISQUALIFIED" }), leader, "race")).toBe("DSQ");
  });

  it("uses best-lap deltas in qualifying", () => {
    const pole = c({ best_lap_time_ms: 90000 });
    expect(classificationGap(c({ position: 2, best_lap_time_ms: 90500 }), pole, "qualifying")).toBe("+0.500");
  });
});

describe("feed view", () => {
  const item = (over: Partial<FeedItem>): FeedItem => ({
    frame: 1, sessionTime: 125, lap: null, group: "race-control", kind: "flag", icon: "none",
    driver: null, headline: "Race", detail: null, chip: null, ...over,
  });

  it("shows the lap when known and the session clock otherwise", () => {
    expect(feedWhen(item({ lap: 11 }))).toBe("L11");
    expect(feedWhen(item({}))).toBe("2:05");
  });

  it("filters by group", () => {
    const items = [item({ group: "stewarding" }), item({}), item({ group: "stewarding" })];

    expect(filterFeed(items, "all")).toHaveLength(3);
    expect(filterFeed(items, "stewarding")).toHaveLength(2);
    expect(filterFeed(items, "race-control")).toHaveLength(1);
  });

  it("collapses to eight items with a show-all button, and expands in place", () => {
    const many = Array.from({ length: 12 }, (_, i) => item({ frame: i, headline: `h${i}` }));

    expect(feedHtml(many, "all", false).match(/<li /g)).toHaveLength(8);
    expect(feedHtml(many, "all", false)).toContain("Show all (12)");
    expect(feedHtml(many, "all", true).match(/<li /g)).toHaveLength(12);
  });

  it("escapes driver names", () => {
    const html = feedHtml([item({ driver: { name: "<b>x</b>", team: "FERRARI" } })], "all", false);

    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;");
  });
});
