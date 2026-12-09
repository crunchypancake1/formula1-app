import { describe, it, expect } from "vitest";
import { buildFacts, standings } from "../src/facts";
import type { ClassRow, SeasonRow, SessionData, WeekendData, WeekendSession } from "../src/weekend";

const start = new Date("2026-11-29T19:00:00Z");

function session(kind: WeekendSession["kind"], type: string): WeekendSession {
  return { session_uid: `uid-${kind}`, session_type: type, kind, start, season_link: "s1", track_id: 26, track_name: "Circuit Zandvoort", country: "Netherlands", total_laps: 20 };
}

function row(driver: string, position: number, extra: Partial<ClassRow> = {}): ClassRow {
  return { driver, team: "Ferrari", position, grid: position, laps: 20, pit_stops: 1, status: "FINISHED", reason: null, best_lap_ms: 88000 + position * 100, total_time: 1800 + position * 4.5, penalty_seconds: 0, ...extra };
}

const race: SessionData = {
  session: session("race", "RACE"),
  rows: [row("Mads", 1, { grid: 3 }), row("Hans", 2, { grid: 1 }), row("Lars", 0, { status: "DID_NOT_FINISH", laps: 7, grid: 2 })],
  collisions: [
    { at: 300, a: "Hans", b: "Lars", severity: 1 },
    { at: 301, a: "Lars", b: "Hans", severity: 1 },
  ],
  retirements: [{ at: 310, driver: "Lars", reason: "DAMAGE" }],
  penalties: [],
};

const season: SeasonRow[] = [
  { weekend_link: "w1", session_type: "RACE", start: new Date("2026-11-22T19:00:00Z"), driver: "Hans", position: 1, status: "FINISHED" },
  { weekend_link: "w1", session_type: "RACE", start: new Date("2026-11-22T19:00:00Z"), driver: "Mads", position: 2, status: "FINISHED" },
  { weekend_link: "w2", session_type: "RACE", start, driver: "Mads", position: 1, status: "FINISHED" },
  { weekend_link: "w2", session_type: "RACE", start, driver: "Hans", position: 2, status: "FINISHED" },
  { weekend_link: "w2", session_type: "SPRINT_RACE", start, driver: "Mads", position: 1, status: "FINISHED" },
];

const data: WeekendData = {
  weekendLink: "w2",
  sessions: [race],
  seasonRows: season,
  collisionHistory: [{ driver: "Lars", collisions: 3, weekends: 2 }],
  trackWinners: [{ start: new Date("2026-06-01T19:00:00Z"), driver: "Hans" }],
};

describe("standings", () => {
  it("adds this weekend's points and tracks places gained", () => {
    const { after, before } = standings(season, "w2");
    expect(before.map((r) => [r.driver, r.points])).toEqual([["Hans", 40], ["Mads", 33]]);
    expect(after.map((r) => [r.driver, r.points, r.change])).toEqual([["Mads", 81, 1], ["Hans", 73, -1]]);
  });
});

describe("buildFacts", () => {
  const built = buildFacts(data);
  const text = built.facts.map((f) => f.text).join("\n");

  it("numbers facts f1, f2, ... in order", () => {
    expect(built.facts.map((f) => f.id)).toEqual(built.facts.map((_, i) => `f${i + 1}`));
  });

  it("states the winner with points and places gained", () => {
    expect(text).toContain("Race P1: Mads (Ferrari)");
    expect(text).toContain("gained 2 places");
    expect(text).toContain("40 points");
  });

  it("reports a retirement with the reason", () => {
    expect(text).toContain("Lars");
    expect(text).toContain("DNF");
    expect(text).toContain("damage");
  });

  it("merges the two log entries of one collision into one incident", () => {
    expect(built.facts.filter((f) => f.text.includes("contact between"))).toHaveLength(1);
  });

  it("brings in a driver's collision history", () => {
    expect(text).toContain("Lars had been involved in 3 earlier collisions across 2 previous weekends");
  });

  it("includes the championship picture and track history", () => {
    expect(text).toContain("Championship after this weekend: P1 Mads, 81 points (33 before)");
    expect(text).toContain("Hans won the league's race here in June 2026");
  });

  it("builds the slug from the track and race date", () => {
    expect(built.slug).toBe("circuit-zandvoort-2026-11-29");
  });

  it("stores race results for the page with league points", () => {
    expect(built.results[0].session).toBe("Race");
    expect(built.results[0].rows[0]).toMatchObject({ driver: "Mads", points: 40 });
    expect(built.results[0].rows[2].detail).toBe("DNF");
  });
});
