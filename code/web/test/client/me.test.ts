import { describe, it, expect } from "vitest";
import { gapTrend, penaltySummary, pushHistory, retiredMessage, wearColor } from "../../client/me/view";

describe("gapTrend", () => {
  it("reads closing, opening and steady from the history", () => {
    expect(gapTrend([2000, 1700, 1400])).toBe("closing");
    expect(gapTrend([1000, 1200, 1500])).toBe("opening");
    expect(gapTrend([1000, 1050, 1020])).toBe("steady");
    expect(gapTrend([1000])).toBe("steady");
  });

  it("keeps a bounded history and ignores missing gaps", () => {
    expect(pushHistory([1, 2, 3, 4, 5, 6], 7)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(pushHistory([1], null)).toEqual([1]);
  });
});

describe("retiredMessage", () => {
  it("names the lap and the reason", () => {
    expect(retiredMessage({ current_lap_num: 23, retirement_reason: "TERMINAL_DAMAGE", result_status: "RETIRED" })).toBe("You retired on lap 23 — Terminal Damage");
  });

  it("says a driver who quit left the session, and a disqualified one was disqualified", () => {
    expect(retiredMessage({ current_lap_num: 4, retirement_reason: "FINISHED", result_status: "RETIRED" })).toBe("You left the session on lap 4");
    expect(retiredMessage({ current_lap_num: 4, retirement_reason: null, result_status: "DISQUALIFIED" })).toBe("You were disqualified on lap 4");
  });
});

describe("summaries", () => {
  it("summarizes stewarding, or nothing", () => {
    expect(penaltySummary({ total_warnings: 2, penalties_seconds: 5 })).toBe("2 warnings · +5s");
    expect(penaltySummary({ total_warnings: 1, penalties_seconds: 0 })).toBe("1 warning");
    expect(penaltySummary({ total_warnings: 0, penalties_seconds: 0 })).toBeNull();
  });

  it("runs the wear colour from green through red and greys out an unknown wear", () => {
    expect(wearColor(0)).toBe("hsl(130 65% 38%)");
    expect(wearColor(100)).toBe("hsl(0 65% 38%)");
    expect(wearColor(null)).toBe("#3a3a46");
  });
});
