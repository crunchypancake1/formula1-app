import { describe, it, expect } from "vitest";
import { buildFeed, penaltyChip } from "../../worker/queries/feed";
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
    team_name: "FERRARI",
    other_driver_name: null,
    penalty_type: "TIME_PENALTY",
    infringement_type: "CORNER_CUTTING_GAINED_TIME",
    time_seconds: 5,
    lap_num: 3,
    places_gained: null,
    ...overrides,
  };
}

function retirement(overrides: Partial<RetirementEventRow> = {}): RetirementEventRow {
  return {
    overall_frame_identifier: 300,
    session_time: 30,
    driver_name: "Driver Two",
    team_name: "MCLAREN_26",
    reason: "MECHANICAL_FAILURE",
    ...overrides,
  };
}

function fastestLap(overrides: Partial<FastestLapEventRow> = {}): FastestLapEventRow {
  return {
    overall_frame_identifier: 400,
    session_time: 40,
    driver_name: "Driver Three",
    team_name: "MERCEDES",
    lap_time: 83.456,
    ...overrides,
  };
}

describe("buildFeed", () => {
  it("orders every source by session time, most recent first", () => {
    const feed = buildFeed(
      [rc({ session_time: 10 })],
      [penalty({ session_time: 20 })],
      [retirement({ session_time: 30 })],
      [fastestLap({ session_time: 40 })]
    );

    expect(feed.map((item) => item.sessionTime)).toEqual([40, 30, 20, 10]);
  });

  it("lists a SEND whose frame identifier is lower below nothing that happened earlier", () => {
    const feed = buildFeed(
      [rc({ event_code: "SEND", session_time: 900, overall_frame_identifier: 5 })],
      [penalty({ session_time: 750, overall_frame_identifier: 9000 })],
      [],
      []
    );

    expect(feed[0].headline).toBe("Session ended");
  });

  it("breaks a session-time tie by frame", () => {
    const feed = buildFeed(
      [rc({ session_time: 10, overall_frame_identifier: 1 })],
      [penalty({ session_time: 10, overall_frame_identifier: 2 })],
      [],
      []
    );

    expect(feed.map((i) => i.frame)).toEqual([2, 1]);
  });

  it("splits a penalty into driver, headline and detail, with the type as the chip", () => {
    const [item] = buildFeed(
      [],
      [penalty({ infringement_type: "CORNER_CUTTING_RAN_WIDE_GAINED_TIME_MINOR", time_seconds: 3 })],
      [],
      []
    );

    expect(item.driver).toEqual({ name: "Driver One", team: "FERRARI" });
    expect(item.headline).toBe("Corner cutting");
    expect(item.detail).toBe("ran wide, gained a small amount of time");
    expect(item.chip).toEqual({ label: "+3s", tone: "amber" });
    expect(item.icon).toBe("flag-bw");
    expect(item.group).toBe("stewarding");
    expect(item.lap).toBe(3);
  });

  it("gives a detail-less infringement a null detail", () => {
    const [item] = buildFeed(
      [],
      [penalty({ infringement_type: "MULTIPLE_WARNINGS", penalty_type: "WARNING", time_seconds: null })],
      [],
      []
    );

    expect(item.headline).toBe("Multiple warnings");
    expect(item.detail).toBeNull();
    expect(item.chip).toEqual({ label: "WARNING", tone: "grey" });
  });

  it("names the other driver in the detail", () => {
    const [item] = buildFeed(
      [],
      [penalty({ other_driver_name: "Driver Two", infringement_type: "BIG_COLLISION" })],
      [],
      []
    );

    expect(item.headline).toBe("Collision");
    expect(item.detail).toBe("caused a big collision with Driver Two");
  });

  it("falls back to displayEnum for an infringement type not in the label table", () => {
    const [item] = buildFeed(
      [],
      [penalty({ infringement_type: "SOME_NEW_INFRINGEMENT", time_seconds: null })],
      [],
      []
    );

    expect(item.headline).toBe("Some New Infringement");
    expect(item.detail).toBeNull();
  });

  it("uses the black flag for a disqualification and the black-and-white flag for everything else", () => {
    const [dsq] = buildFeed([], [penalty({ penalty_type: "DISQUALIFIED", time_seconds: null })], [], []);
    const [warn] = buildFeed([], [penalty({ penalty_type: "WARNING", time_seconds: null })], [], []);
    const [lap] = buildFeed([], [penalty({ penalty_type: "THIS_LAP_INVALIDATED", time_seconds: null })], [], []);

    expect(dsq.icon).toBe("flag-black");
    expect(dsq.chip?.label).toBe("DSQ");
    expect(warn.icon).toBe("flag-bw");
    expect(lap.icon).toBe("flag-bw");
    expect(lap.chip?.label).toBe("LAP DELETED");
  });

  it("formats a fastest-lap event's seconds as m:ss.mmm", () => {
    const [item] = buildFeed([], [], [], [fastestLap({ lap_time: 83.456 })]);

    expect(item.headline).toBe("Fastest lap");
    expect(item.detail).toBe("1:23.456");
    expect(item.icon).toBe("stopwatch");
    expect(item.group).toBe("race-control");
  });

  it("renders a retirement as a grey DNF chip with the humanized reason", () => {
    const [item] = buildFeed([], [], [retirement({ reason: "TERMINAL_DAMAGE" })], []);

    expect(item.headline).toBe("Retired");
    expect(item.detail).toBe("terminal damage");
    expect(item.chip).toEqual({ label: "DNF", tone: "grey" });
    expect(item.driver?.name).toBe("Driver Two");
  });

  it("reports a driver who quit as having left the session", () => {
    const [item] = buildFeed([], [], [retirement({ reason: "FINISHED" })], []);

    expect(item.headline).toBe("Left the session");
    expect(item.detail).toBeNull();
  });

  it("shows the safety car as a board with an SC chip, the virtual one as VSC", () => {
    const [sc] = buildFeed(
      [rc({ event_code: "SCAR", safety_car_type: "FULL", safety_car_event_type: "DEPLOYED" })],
      [],
      [],
      []
    );
    const [vsc] = buildFeed(
      [rc({ event_code: "SCAR", safety_car_type: "VIRTUAL", safety_car_event_type: "DEPLOYED" })],
      [],
      [],
      []
    );

    expect(sc.icon).toBe("board-sc");
    expect(sc.chip?.label).toBe("SC");
    expect(sc.detail).toBe("deployed");
    expect(vsc.icon).toBe("board-vsc");
    expect(vsc.chip?.label).toBe("VSC");
    expect(vsc.kind).toBe("safety-car");
  });

  it("gives chequered and red flag events their own flags", () => {
    const [chequered] = buildFeed([rc({ event_code: "CHQF" })], [], [], []);
    const [red] = buildFeed([rc({ event_code: "RDFL" })], [], [], []);

    expect(chequered.icon).toBe("flag-chequered");
    expect(red.icon).toBe("flag-red");
  });

  it("marks overtake mode enabled with a green chip", () => {
    const [item] = buildFeed([rc({ event_code: "OVEN" })], [], [], []);

    expect(item.chip).toEqual({ label: "OVERTAKE", tone: "green" });
  });

  it("drops a SCAR event whose type is NONE rather than showing a blank line", () => {
    expect(buildFeed([rc({ event_code: "SCAR", safety_car_type: "NONE" })], [], [], [])).toEqual([]);
  });

  it("includes the reason on a DRS-disabled event", () => {
    const [item] = buildFeed(
      [rc({ event_code: "DRSD", drs_disabled_reason: "SAFETY_CAR_DEPLOYED" })],
      [],
      [],
      []
    );

    expect(item.headline).toBe("DRS disabled");
    expect(item.detail).toBe("safety car deployed");
    expect(item.kind).toBe("drs");
  });

  it("caps the merged feed even when every source is full", () => {
    const many = Array.from({ length: 60 }, (_, i) => rc({ overall_frame_identifier: i, session_time: i }));
    const feed = buildFeed(many, [penalty()], [retirement()], [fastestLap()]);

    expect(feed.length).toBe(40);
  });
});

describe("penaltyChip", () => {
  const chip = (penalty_type: string, time_seconds: number | null = null, places_gained: number | null = null) =>
    penaltyChip({ penalty_type, time_seconds, places_gained });

  it("maps each penalty family to its chip and severity colour", () => {
    expect(chip("DRIVE_THROUGH")).toEqual({ label: "DRIVE-THROUGH", tone: "red" });
    expect(chip("STOP_GO")).toEqual({ label: "STOP & GO", tone: "red" });
    expect(chip("TIME_PENALTY", 10)).toEqual({ label: "+10s", tone: "amber" });
    expect(chip("TIME_PENALTY")).toEqual({ label: "TIME PENALTY", tone: "amber" });
    expect(chip("GRID_PENALTY", null, 3)).toEqual({ label: "GRID +3", tone: "amber" });
  });

  it("degrades an unknown penalty type to its own name", () => {
    expect(chip("SOMETHING_NEW")).toEqual({ label: "SOMETHING NEW", tone: "grey" });
  });
});
