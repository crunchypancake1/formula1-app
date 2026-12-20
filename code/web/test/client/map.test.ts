import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveResponse } from "../../shared/api";
import type { BoardRow } from "../../shared/board";
import { TrackMap } from "../../client/dashboard/map";

function stubDom() {
  const rafs = new Map<number, FrameRequestCallback>();
  let id = 0;
  const listeners = { add: 0 };
  const observer = { observe: 0, disconnect: 0 };
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    rafs.set(++id, cb);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => rafs.delete(n));
  vi.stubGlobal("performance", { now: () => 1000 });
  const target = () => ({
    addEventListener: (_: string, __: unknown, opts?: { signal?: AbortSignal }) => {
      listeners.add += 1;
      opts?.signal?.addEventListener("abort", () => (listeners.add -= 1));
    },
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {
        observer.observe += 1;
      }
      disconnect() {
        observer.disconnect += 1;
      }
    }
  );
  vi.stubGlobal("window", target());
  vi.stubGlobal("document", { ...target(), hidden: false });
  return { rafs, listeners, observer };
}

function container() {
  return {
    querySelector: () => null,
    querySelectorAll: () => [],
    innerHTML: "",
    style: {},
    classList: { toggle: () => {} },
    appendChild: () => {},
  } as unknown as HTMLElement;
}

function row(id: number, over: Partial<BoardRow> = {}): BoardRow {
  return {
    user_id: id, driver_name: `D${id}`, team_name: "FERRARI", team_display_name: "Ferrari", race_number: id,
    position: id, grid_position: id, state: "running", status: null, gap_leader_ms: null, gap_ahead_ms: null, laps_down: 0,
    current_lap_num: 1, current_lap_invalid: false, last_lap_time_ms: null, best_lap_time_ms: null,
    sector1_time_ms: null, sector2_time_ms: null, visual_tyre_compound: null, tyres_age_laps: null, num_pit_stops: null,
    penalties_seconds: null, total_warnings: null, overtake_active: false, pit_status: "NONE", result_status: "ACTIVE",
    driver_status: "ON_TRACK", retirement_reason: null, lap_distance: 100, speed: 100,
    ...over,
  };
}

const status = { kind: "green" as const, label: "GREEN", yellowZones: [] };
const live = (board: BoardRow[]): LiveResponse => ({
  state: "live", kind: "qualifying", board, track: null, timeline: null, you: null,
  session: { session_uid: "1", session_type: "QUALIFYING_1", track_id: 1, total_laps: 1 },
});
type Internals = { cars: Map<number, { dist: number }> };

describe("TrackMap", () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it("leaves one animation loop and no listeners once earlier maps are destroyed", () => {
    const { rafs, listeners, observer } = stubDom();
    const a = new TrackMap(container());
    const b = new TrackMap(container());
    expect(rafs.size).toBe(2);

    a.destroy();
    b.destroy();
    expect(rafs.size).toBe(0);
    expect(listeners.add).toBe(0);
    expect(observer.observe).toBe(2);
    expect(observer.disconnect).toBe(2);

    const c = new TrackMap(container());
    expect(rafs.size).toBe(1);
    c.destroy();
  });

  it("keeps a garaged car on the map when a position sample leaves it out", async () => {
    stubDom();
    const map = new TrackMap(container());
    await map.update(live([row(1), row(2, { state: "pit" })]), status);
    expect((map as unknown as Internals).cars.size).toBe(2);

    map.ingestPositions({ live: true, positions: [{ user_id: 1, lap_distance: 150, speed: 100, position: 1, pit_status: "NONE", result_status: "ACTIVE" }] });

    expect((map as unknown as Internals).cars.size).toBe(2);
    map.destroy();
  });

  it("does not create cars from position samples, and lets position samples own movement", async () => {
    stubDom();
    const map = new TrackMap(container());
    await map.update(live([row(1)]), status);

    map.ingestPositions({ live: true, positions: [
      { user_id: 1, lap_distance: 180, speed: 100, position: 1, pit_status: "NONE", result_status: "ACTIVE" },
      { user_id: 9, lap_distance: 10, speed: 100, position: 2, pit_status: "NONE", result_status: "ACTIVE" },
    ] });
    await map.update(live([row(1, { lap_distance: 120 })]), status);

    const cars = (map as unknown as Internals).cars;
    expect([...cars.keys()]).toEqual([1]);
    expect(cars.get(1)!.dist).toBe(180);
    map.destroy();
  });

  it("removes a car the board no longer lists", async () => {
    stubDom();
    const map = new TrackMap(container());
    await map.update(live([row(1), row(2)]), status);
    await map.update(live([row(1)]), status);

    expect([...(map as unknown as Internals).cars.keys()]).toEqual([1]);
    map.destroy();
  });
});
