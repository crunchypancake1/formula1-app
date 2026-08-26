import { describe, it, expect } from "vitest";
import { buildFeed } from "../../worker/queries/feed";
import type {
  FastestLapEventRow,
  PenaltyEventRow,
  RaceControlEventRow,
  RetirementEventRow,
} from "@f1/db";

function rc(overrides: Partial<RaceControlEventRow> = {}): RaceControlEventRow {
  return {
    overall_frame_identifier: 100,
    session_time: 10,
    event_code: "LGOT",
    safety_car_type: null,
    safety_car_event_type: null,
    num_lights: null,
    drs_disabled_reason: null,
    ...overrides,
  };
}

function penalty(overrides: Partial<PenaltyEventRow> = {}): PenaltyEventRow {
  return {
    overall_frame_identifier: 200,
    session_time: 20,
    driver_name: "Driver One",
    other_driver_name: null,
    penalty_type: "TIME_PENALTY",
    infringement_type: "CORNER_CUTTING_GAINED_TIME",
    time_seconds: 5,
    ...overrides,
  };
}

function retirement(overrides: Partial<RetirementEventRow> = {}): RetirementEventRow {
  return {
    overall_frame_identifier: 300,
    session_time: 30,
    driver_name: "Driver Two",
    reason: "MECHANICAL_FAILURE",
    ...overrides,
  };
}

function fastestLap(overrides: Partial<FastestLapEventRow> = {}): FastestLapEventRow {
  return {
    overall_frame_identifier: 400,
    session_time: 40,
    driver_name: "Driver Three",
    lap_time: 83.456,
    ...overrides,
  };
}

describe("buildFeed", () => {
  it("orders every source by overall_frame_identifier, most recent first", () => {
    const feed = buildFeed(
      [rc({ overall_frame_identifier: 100 })],
      [penalty({ overall_frame_identifier: 200 })],
      [retirement({ overall_frame_identifier: 300 })],
      [fastestLap({ overall_frame_identifier: 400 })]
    );

    expect(feed.map((item) => item.frame)).toEqual([400, 300, 200, 100]);
  });

  it("renders a penalty with a time_seconds value as 'Ns · infringement'", () => {
    const [item] = buildFeed([], [penalty({ time_seconds: 5 })], [], []);

    expect(item.message).toBe("Driver One — 5s · Corner cutting, gained time");
    expect(item.kind).toBe("penalty");
    expect(item.icon).toBe("time-penalty");
  });

  it("drops the time qualifier when there is no time value (e.g. a warning)", () => {
    const [item] = buildFeed(
      [],
      [penalty({ time_seconds: null, penalty_type: "WARNING" })],
      [],
      []
    );

    expect(item.message).toBe("Driver One — Corner cutting, gained time");
    expect(item.icon).toBe("warning");
  });

  it("never spells the penalty type out in the message text — only the icon carries it", () => {
    const [item] = buildFeed(
      [],
      [penalty({ penalty_type: "DISQUALIFIED", time_seconds: null })],
      [],
      []
    );

    expect(item.message).not.toMatch(/disqualif/i);
    expect(item.icon).toBe("disqualified");
  });

  it("names the other driver for a penalty involving two cars", () => {
    const [item] = buildFeed(
      [],
      [penalty({ other_driver_name: "Driver Two", infringement_type: "BIG_COLLISION" })],
      [],
      []
    );

    expect(item.message).toContain("with Driver Two");
  });

  it("falls back to displayEnum for an infringement type not in the label table", () => {
    const [item] = buildFeed(
      [],
      [penalty({ infringement_type: "SOME_NEW_INFRINGEMENT", time_seconds: null })],
      [],
      []
    );

    expect(item.message).toBe("Driver One — Some New Infringement");
  });

  it("assigns lap-invalid icons to the lap-invalidation penalty group", () => {
    const [item] = buildFeed(
      [],
      [penalty({ penalty_type: "THIS_LAP_INVALIDATED_WITHOUT_REASON", time_seconds: null })],
      [],
      []
    );

    expect(item.icon).toBe("lap-invalid");
  });

  it("assigns drive-through icons to drive-through and reminder penalties", () => {
    const [item] = buildFeed(
      [],
      [penalty({ penalty_type: "PENALTY_REMINDER", time_seconds: null })],
      [],
      []
    );

    expect(item.icon).toBe("drive-through");
  });

  it("assigns stop-go icons to stop-go and parked-too-long penalties", () => {
    const [item] = buildFeed(
      [],
      [penalty({ penalty_type: "PARKED_TOO_LONG_TIMER", time_seconds: null })],
      [],
      []
    );

    expect(item.icon).toBe("stop-go");
  });

  it("assigns grid-penalty icons to grid and formation-lap-removal penalties", () => {
    const [item] = buildFeed(
      [],
      [penalty({ penalty_type: "REMOVED_FROM_FORMATION_LAP", time_seconds: null })],
      [],
      []
    );

    expect(item.icon).toBe("grid-penalty");
  });

  it("assigns retirement icons to RETIRED penalties", () => {
    const [item] = buildFeed(
      [],
      [penalty({ penalty_type: "RETIRED", time_seconds: null })],
      [],
      []
    );

    expect(item.icon).toBe("retirement");
  });

  it("formats a fastest-lap event's seconds as m:ss.mmm, not raw seconds", () => {
    const [item] = buildFeed([], [], [], [fastestLap({ lap_time: 83.456 })]);

    expect(item.message).toBe("Driver Three sets fastest lap — 1:23.456");
  });

  it("renders a retirement with a humanized reason", () => {
    const [item] = buildFeed([], [], [retirement({ reason: "TERMINAL_DAMAGE" })], []);

    expect(item.message).toBe("Driver Two has retired — Terminal Damage");
    expect(item.icon).toBe("retirement");
  });

  it("builds a safety car message from type + event", () => {
    const [item] = buildFeed(
      [rc({ event_code: "SCAR", safety_car_type: "VIRTUAL", safety_car_event_type: "DEPLOYED" })],
      [],
      [],
      []
    );

    expect(item.message).toBe("Virtual Safety Car deployed");
    expect(item.kind).toBe("safety-car");
    expect(item.icon).toBe("safety-car");
  });

  it("assigns a fastest-lap icon to a fastest-lap event", () => {
    const [item] = buildFeed([], [], [], [fastestLap()]);

    expect(item.icon).toBe("fastest-lap");
  });

  it("assigns flag icons to chequered and red flag events", () => {
    const [chequered] = buildFeed([rc({ event_code: "CHQF" })], [], [], []);
    const [red] = buildFeed([rc({ event_code: "RDFL" })], [], [], []);

    expect(chequered.icon).toBe("flag-chequered");
    expect(red.icon).toBe("flag-red");
  });

  it("drops a SCAR event whose type is NONE rather than showing a blank line", () => {
    const feed = buildFeed(
      [rc({ event_code: "SCAR", safety_car_type: "NONE" })],
      [],
      [],
      []
    );

    expect(feed).toEqual([]);
  });

  it("includes the reason on a DRS-disabled event", () => {
    const [item] = buildFeed(
      [rc({ event_code: "DRSD", drs_disabled_reason: "SAFETY_CAR_DEPLOYED" })],
      [],
      [],
      []
    );

    expect(item.message).toBe("DRS disabled — Safety Car Deployed");
    expect(item.kind).toBe("drs");
    expect(item.icon).toBe("drs");
  });

  it("caps the merged feed at 30 items even when every source is full", () => {
    const many = Array.from({ length: 40 }, (_, i) => rc({ overall_frame_identifier: i }));
    const feed = buildFeed(many, [penalty()], [retirement()], [fastestLap()]);

    expect(feed.length).toBe(30);
  });
});
