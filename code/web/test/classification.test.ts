import { describe, it, expect } from "vitest";
import type { ProvisionalResult, QualifyingResult, RaceResult } from "@f1/db";
import { fromProvisional, fromQualifying, fromRace } from "../worker/classification";

const identity = new Map([[7, { driver_name: "Seven", team_name: "FERRARI", race_number: 7 }]]);

describe("classification mapping", () => {
  it("decorates a game race result with the roster's team and number", () => {
    const rows = [
      { user_id: 7, driver_name: "x", position: 1, num_laps: 5, grid_position: 3, num_pit_stops: 1, result_status: "FINISHED", penalties_time: 5, best_lap_time_ms: 90000, total_race_time: 500.5, source: "game" },
    ] as unknown as RaceResult[];

    const c = fromRace(rows, identity);

    expect(c.source).toBe("game");
    expect(c.rows[0]).toMatchObject({ driver_name: "Seven", team_name: "FERRARI", race_number: 7, grid_position: 3, penalties_seconds: 5 });
  });

  it("reports derived when every row was built from frames", () => {
    const rows = [{ user_id: 7, position: 1, source: "derived" }] as unknown as RaceResult[];

    expect(fromRace(rows, identity).source).toBe("derived");
  });

  it("maps a qualifying result without grid or pit data", () => {
    const rows = [{ user_id: 7, driver_name: "x", position: 2, num_laps: 3, result_status: "ACTIVE", best_lap_time_ms: 91000, penalties_time: null }] as unknown as QualifyingResult[];

    const c = fromQualifying(rows, identity);

    expect(c.rows[0].grid_position).toBeNull();
    expect(c.rows[0].best_lap_time_ms).toBe(91000);
  });

  it("marks a last-frame standing provisional and keeps its gap", () => {
    const rows = [{ user_id: 7, driver_name: "x", discord_id: null, position: 4, num_laps: 9, result_status: "ACTIVE", best_lap_time_ms: null, gap_to_leader_ms: 12000 }] as ProvisionalResult[];

    const c = fromProvisional(rows, identity as never);

    expect(c.source).toBe("provisional");
    expect(c.rows[0].gap_to_leader_ms).toBe(12000);
  });
});
