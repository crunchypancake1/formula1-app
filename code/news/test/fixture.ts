import type { RaceData, ResultRow } from "../src/generate/data/types";

const NAMES = ["Mads_GT", "Jonas_Slipstream", "Kasper_Racing", "Oliver_Apex", "Freja_Flat_Out", "LateBrakeLasse", "Player 4", "Sune_Sends_It"];

/** Two more earlier races, so history counts as established. */
export const otherRaces = ["b", "c"].map((sessionUid) => ({
  userId: 3, sessionUid, startedAt: "2026-11-08T18:00:00Z", trackId: 9, position: 6, grid: 6, status: "FINISHED", points: null,
}));

export function fixture(overrides: Partial<RaceData> = {}): RaceData {
  const result: ResultRow[] = NAMES.map((_, i) => ({
    userId: i + 1,
    position: i + 1,
    grid: [1, 4, 3, 5, 9, 6, 7, 2][i],
    numLaps: i === 7 ? 12 : 29,
    stops: 1,
    status: i === 7 ? "DID_NOT_FINISH" : "FINISHED",
    reason: i === 7 ? "MECHANICAL_FAILURE" : null,
    bestLapMs: 90512 + i * 300,
    points: i < 3 ? [25, 18, 15][i] : null,
    totalTime: i === 7 ? null : 2705.123 + i * 9.378,
    penaltySec: i === 5 ? 5 : 0,
    numPenalties: i === 5 ? 1 : 0,
    stintCompounds: [17, 18],
    stintEnds: [13, 29],
  }));
  const drivers: RaceData["drivers"] = {};
  NAMES.forEach((name, i) => {
    drivers[i + 1] = { userId: i + 1, name, anonymous: /^Player \d+$/.test(name), teamId: Math.floor(i / 2), team: `Team ${Math.floor(i / 2)}`, raceNumber: i + 10, telemetryPublic: true };
  });
  // lap times: driver 1 and 3 run within 0.5 s of each other for 5 laps
  const laps: RaceData["laps"] = {};
  for (let u = 1; u <= 7; u++) laps[u] = Array.from({ length: 29 }, (_, l) => 90000 + u * 300 + (u === 3 && l >= 5 && l < 10 ? -280 : 0));
  return {
    meta: {
      sessionUid: "123",
      weekendLink: "w1",
      seasonLink: null,
      startedAt: "2026-12-06T18:00:00Z",
      track: "Yas Marina Circuit",
      country: "UAE",
      totalLaps: 29,
      sessionType: "RACE",
      source: "game",
      startWeather: "CLEAR",
      endWeather: "CLEAR",
      rained: false,
      safetyCars: 0,
      virtualSafetyCars: 1,
      redFlags: 0,
      safetyCarEvents: [{ kind: "virtual safety car", time: 400, lap: 5 }],
      raceStartTime: 10,
    },
    drivers,
    result,
    quali: { sessionType: "SHORT_QUALIFYING", rows: [{ userId: 1, position: 1, bestLapMs: 89011 }, { userId: 8, position: 2, bestLapMs: 89128 }] },
    sprint: null,
    lapPositions: [
      { lap: 1, order: [1, 5, 3, 2, 4, 6, 7, 8] },
      { lap: 2, order: [1, 3, 2, 4, 5, 6, 7] },
    ],
    laps,
    collisions: [{ userId1: 4, userId2: 8, severity: 1, lap: 1 }],
    penalties: [{ userId: 6, otherUserId: null, type: "TIME_PENALTY", infringement: "CORNER_CUTTING_GAINED_TIME", seconds: 5, lap: 22, placesGained: null }],
    retirements: [{ userId: 8, reason: "MECHANICAL_FAILURE", lap: 12 }],
    overtakes: [{ overtakerId: 2, overtakenId: 3, lap: 27 }],
    fastest: { userId: 4, lapMs: 90026, lap: 27 },
    trackId: 30,
    history: [
      { userId: 1, sessionUid: "a", startedAt: "2026-11-01T18:00:00Z", trackId: 9, position: 3, grid: 2, status: "FINISHED", points: null },
      { userId: 2, sessionUid: "a", startedAt: "2026-11-01T18:00:00Z", trackId: 9, position: 5, grid: 2, status: "FINISHED", points: null },
      ...otherRaces,
    ],
    season: null,
    ...overrides,
  };
}
