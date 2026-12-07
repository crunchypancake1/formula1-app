import { describe, it, expect } from "vitest";
import type { PositionRow } from "@f1/db";
import { onTrackPositions, resolvePosition } from "../../worker/queries/positions";

function row(overrides: Partial<PositionRow> = {}): PositionRow {
  return {
    user_id: 1,
    lap_distance: 1234.5,
    speed: 312,
    position: 1,
    current_lap_num: 12,
    pit_status: 0,
    result_status: 2,
    timestamp: new Date("2026-08-19T18:10:00Z"),
    ...overrides,
  };
}

describe("resolvePosition", () => {
  it("resolves pit_status and result_status to member names", () => {
    const p = resolvePosition(row());

    expect(p.pit_status).toBe("NONE");
    expect(p.result_status).toBe("ACTIVE");
  });

  it("leaves the non-enum columns untouched", () => {
    const p = resolvePosition(row());

    expect(p.user_id).toBe(1);
    expect(p.lap_distance).toBe(1234.5);
    expect(p.speed).toBe(312);
    expect(p.current_lap_num).toBe(12);
  });

  it("keeps a code of 0 distinct from a withheld NULL", () => {
    expect(resolvePosition(row({ pit_status: 0 })).pit_status).toBe("NONE");
    expect(resolvePosition(row({ pit_status: null })).pit_status).toBeNull();
  });

  it("resolves the pit and retirement states the motion model freezes on", () => {
    expect(resolvePosition(row({ pit_status: 2 })).pit_status).toBe("IN_PIT_AREA");
    expect(resolvePosition(row({ result_status: 7 })).result_status).toBe("RETIRED");
  });
});

describe("onTrackPositions", () => {
  const at = (s: number) => new Date(Date.UTC(2026, 7, 19, 18, 10, s));

  it("drops a car whose newest frame trails the field's by more than the stale window", () => {
    const out = onTrackPositions([
      row({ user_id: 1, timestamp: at(30) }),
      row({ user_id: 2, timestamp: at(25) }),
      row({ user_id: 3, timestamp: at(5) }),
    ]);

    expect(out.map((p) => p.user_id)).toEqual([1, 2]);
  });

  it("drops retired cars even when their last frame is fresh", () => {
    const out = onTrackPositions([row({ user_id: 1 }), row({ user_id: 2, result_status: 7 })]);

    expect(out.map((p) => p.user_id)).toEqual([1]);
  });
});
