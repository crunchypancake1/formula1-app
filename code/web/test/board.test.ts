import { describe, it, expect } from "vitest";
import type { LiveDriver } from "@f1/db";
import { buildBoard } from "../worker/board";
import {
  currentLapOf,
  lapsDown,
  meState,
  neighboursOf,
  sessionKind,
  type BoardRow,
} from "../shared/board";

const T0 = Date.UTC(2026, 11, 6, 20, 0, 0);

function driver(id: number, overrides: Partial<LiveDriver> = {}): LiveDriver {
  return {
    user_id: id,
    car_index: id,
    driver_name: `Driver ${id}`,
    team_name: "MCLAREN_26",
    team_display_name: "McLaren '26",
    race_number: id,
    position: id,
    grid_position: id,
    current_lap_num: 5,
    sector: "SECTOR_1",
    lap_distance: 1000,
    total_distance: 20000 - id * 10,
    last_lap_time_ms: 90000 + id,
    current_lap_time_ms: 10000,
    sector1_time_ms: null,
    sector2_time_ms: null,
    gap_to_leader_ms: (id - 1) * 1000,
    gap_to_car_ahead_ms: id > 1 ? 1000 : 0,
    pit_status: "NONE",
    driver_status: "ON_TRACK",
    result_status: "ACTIVE",
    current_lap_invalid: false,
    actual_tyre_compound: "C3",
    visual_tyre_compound: "MEDIUM",
    tyres_age_laps: 4,
    num_pit_stops: 0,
    penalties_seconds: 0,
    total_warnings: 0,
    speed: 250,
    overtake_active: false,
    best_lap_time_ms: 90000 + id,
    frame_at: new Date(T0),
    retirement_reason: null,
    ...overrides,
  };
}

const race = { kind: "race" as const, sessionType: "RACE", trackLength: 5000 };
const quali = { kind: "qualifying" as const, sessionType: "QUALIFYING_1", trackLength: 5000 };

describe("buildBoard — race", () => {
  it("orders running cars by position and numbers them 1..n", () => {
    const board = buildBoard([driver(3), driver(1), driver(2)], race);

    expect(board.map((r) => r.user_id)).toEqual([1, 2, 3]);
    expect(board.map((r) => r.position)).toEqual([1, 2, 3]);
  });

  it("moves a car whose frames stopped below the running cars, so no position is duplicated", () => {
    const board = buildBoard(
      [
        driver(1),
        driver(2, { position: 5, frame_at: new Date(T0 - 60_000) }),
        driver(3, { position: 5 }),
      ],
      race
    );

    expect(board.map((r) => [r.user_id, r.position, r.state])).toEqual([
      [1, 1, "running"],
      [3, 2, "running"],
      [2, null, "out"],
    ]);
    expect(board[2].status).toEqual({ kind: "dnf", label: "DNF" });
  });

  it("treats a confirmed retirement as out even while its last frame is fresh", () => {
    const board = buildBoard([driver(1), driver(2, { retirement_reason: "TERMINAL_DAMAGE" })], race);

    expect(board[1].state).toBe("out");
    expect(board[1].position).toBeNull();
  });

  it("keeps a car that crossed the line on the board even though its frames stopped", () => {
    const board = buildBoard(
      [driver(1), driver(2, { result_status: "FINISHED", frame_at: new Date(T0 - 120_000) })],
      race
    );

    expect(board[1].state).toBe("finished");
    expect(board[1].position).toBe(2);
  });

  it("lists cars with no frame yet last, in car order, without a position", () => {
    const board = buildBoard([driver(2, { frame_at: null, position: null }), driver(1)], race);

    expect(board.map((r) => [r.user_id, r.state, r.position])).toEqual([
      [1, "running", 1],
      [2, "waiting", null],
    ]);
  });

  it("marks a car in the pit lane as PIT, ahead of an unserved penalty", () => {
    const [row] = buildBoard([driver(1, { pit_status: "IN_PIT_AREA", penalties_seconds: 5 })], race);

    expect(row.state).toBe("pit");
    expect(row.status?.label).toBe("PIT");
  });

  it("shows an unserved time penalty, then overtake, as the single chip", () => {
    const board = buildBoard(
      [driver(1, { overtake_active: true, penalties_seconds: 5 }), driver(2, { overtake_active: true })],
      race
    );

    expect(board[0].status).toEqual({ kind: "penalty", label: "+5s" });
    expect(board[1].status).toEqual({ kind: "overtake", label: "OVERTAKE" });
  });

  it("ignores driver_status in a race, where other players always read 'in lap'", () => {
    const [row] = buildBoard([driver(1, { driver_status: "IN_LAP" })], race);

    expect(row.status).toBeNull();
  });

  it("counts a car a full lap behind the leader as lapped", () => {
    const board = buildBoard(
      [driver(1, { total_distance: 20000 }), driver(2, { total_distance: 14900 })],
      race
    );

    expect(board[0].laps_down).toBe(0);
    expect(board[1].laps_down).toBe(1);
  });

  it("gives the leader no gap and everyone else the game's gaps", () => {
    const board = buildBoard([driver(1), driver(2, { gap_to_leader_ms: 2500, gap_to_car_ahead_ms: 800 })], race);

    expect(board[0].gap_leader_ms).toBeNull();
    expect(board[1].gap_leader_ms).toBe(2500);
    expect(board[1].gap_ahead_ms).toBe(800);
  });
});

describe("buildBoard — qualifying", () => {
  it("orders by best lap with cars that have no time last", () => {
    const board = buildBoard(
      [
        driver(1, { best_lap_time_ms: 91000 }),
        driver(2, { best_lap_time_ms: 90000 }),
        driver(3, { best_lap_time_ms: null }),
      ],
      quali
    );

    expect(board.map((r) => r.user_id)).toEqual([2, 1, 3]);
    expect(board.map((r) => r.position)).toEqual([1, 2, 3]);
  });

  it("derives gaps to P1 and to the car ahead from best laps", () => {
    const board = buildBoard(
      [
        driver(1, { best_lap_time_ms: 90000 }),
        driver(2, { best_lap_time_ms: 90400 }),
        driver(3, { best_lap_time_ms: 91000 }),
      ],
      quali
    );

    expect(board.map((r) => r.gap_leader_ms)).toEqual([null, 400, 1000]);
    expect(board.map((r) => r.gap_ahead_ms)).toEqual([null, 400, 600]);
  });

  it("keeps a car in the garage on the board as PIT instead of dropping it", () => {
    const board = buildBoard(
      [driver(1), driver(2, { frame_at: new Date(T0 - 90_000), best_lap_time_ms: 90500 })],
      quali
    );

    expect(board[1].state).toBe("pit");
    expect(board[1].status).toEqual({ kind: "pit", label: "PIT" });
    expect(board[1].position).toBe(2);
  });

  it("shows a car that has not left the garage as PIT, at the bottom, with a position", () => {
    const board = buildBoard([driver(1), driver(2, { frame_at: null, best_lap_time_ms: null, position: null })], quali);

    expect(board[1].state).toBe("waiting");
    expect(board[1].status?.label).toBe("PIT");
    expect(board[1].position).toBe(2);
  });

  it("reports out lap, push lap and in lap from driver_status", () => {
    const board = buildBoard(
      [
        driver(1, { driver_status: "OUT_LAP", best_lap_time_ms: 90000 }),
        driver(2, { driver_status: "FLYING_LAP", best_lap_time_ms: 90100 }),
        driver(3, { driver_status: "IN_LAP", best_lap_time_ms: 90200 }),
      ],
      quali
    );

    expect(board.map((r) => r.status?.label)).toEqual(["OUT LAP", "PUSH", "IN LAP"]);
  });

  it("never shows OVERTAKE in qualifying", () => {
    const [row] = buildBoard([driver(1, { overtake_active: true })], quali);

    expect(row.status).toBeNull();
  });

  it("hides drivers an earlier segment eliminated, and cars the game marks inactive", () => {
    const board = buildBoard(
      [driver(1), driver(2), driver(3, { result_status: "INACTIVE" })],
      { ...quali, sessionType: "QUALIFYING_2", eliminated: new Set([2]) }
    );

    expect(board.map((r) => r.user_id)).toEqual([1]);
  });
});

describe("lapsDown", () => {
  it("floors the distance behind into whole laps", () => {
    expect(lapsDown(20000, 15100, 5000)).toBe(0);
    expect(lapsDown(20000, 14999, 5000)).toBe(1);
    expect(lapsDown(20000, 9000, 5000)).toBe(2);
  });

  it("is zero when anything is unknown", () => {
    expect(lapsDown(null, 1, 5000)).toBe(0);
    expect(lapsDown(20000, null, 5000)).toBe(0);
    expect(lapsDown(20000, 100, null)).toBe(0);
  });
});

describe("sessionKind", () => {
  it("classifies every session type", () => {
    expect(sessionKind("RACE")).toBe("race");
    expect(sessionKind("SPRINT_RACE")).toBe("race");
    expect(sessionKind("QUALIFYING_3")).toBe("qualifying");
    expect(sessionKind("SPRINT_SHOOTOUT_1")).toBe("qualifying");
    expect(sessionKind("PRACTICE_2")).toBe("practice");
  });
});

describe("/me helpers", () => {
  const board: BoardRow[] = buildBoard([driver(1), driver(2), driver(3), driver(4, { retirement_reason: "FINISHED" })], race);
  const row = (id: number) => board.find((r) => r.user_id === id)!;

  it("finds the cars either side among those still on the tower", () => {
    expect(neighboursOf(board, 2).ahead?.user_id).toBe(1);
    expect(neighboursOf(board, 2).behind?.user_id).toBe(3);
    expect(neighboursOf(board, 3).behind).toBeNull();
    expect(neighboursOf(board, 1).ahead).toBeNull();
  });

  it("maps a board row to the /me layout it calls for", () => {
    expect(meState(row(1), false)).toBe("racing");
    expect(meState(row(4), false)).toBe("retired");
    expect(meState(row(1), true)).toBe("ended");
    expect(meState(buildBoard([driver(1, { pit_status: "PITTING" })], race)[0], false)).toBe("pit");
    expect(meState(buildBoard([driver(1, { frame_at: null })], race)[0], false)).toBe("waiting");
    expect(meState(buildBoard([driver(1, { result_status: "FINISHED" })], race)[0], false)).toBe("finished");
  });

  it("reads the current lap from cars still running", () => {
    const withLaps = buildBoard([driver(1, { current_lap_num: 11 }), driver(2, { current_lap_num: 30, retirement_reason: "X" })], race);

    expect(currentLapOf(withLaps)).toBe(11);
  });
});
