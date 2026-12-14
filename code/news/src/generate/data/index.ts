import type { Sql } from "@f1/db";
import * as events from "./events";
import * as history from "./history";
import * as lapq from "./laps";
import { meta } from "./meta";
import * as res from "./result";
import * as weekend from "./weekend";
import type { RaceData } from "./types";

export type { RaceData } from "./types";

/** Cumulative-time lookup built from the leader's laps; null when the lap can't be placed. */
export function makeLapAt(raceStart: number | null, leaderLaps: (number | null)[] | undefined): events.LapAt {
  if (raceStart === null || !leaderLaps) return () => null;
  const ends: number[] = [];
  let total = 0;
  for (const ms of leaderLaps) {
    if (ms === null) break;
    total += ms / 1000;
    ends.push(total);
  }
  return (t) => {
    const elapsed = t - raceStart;
    if (elapsed < 0) return null;
    const i = ends.findIndex((end) => end >= elapsed);
    return i === -1 ? null : i + 1;
  };
}

export async function loadData(sql: Sql, sessionUid: string): Promise<RaceData> {
  const m = await meta(sql, sessionUid);
  if (!m) throw new Error(`session ${sessionUid} not found`);
  const { trackId, ...base } = m;

  const [result, drivers, quali, sprint, lapPositions, laps, fastest, penalties, hist] = await Promise.all([
    res.result(sql, sessionUid),
    res.drivers(sql, sessionUid),
    weekend.quali(sql, base.weekendLink, base.startedAt),
    weekend.sprint(sql, base.weekendLink),
    lapq.lapPositions(sql, sessionUid),
    lapq.laps(sql, sessionUid),
    lapq.fastest(sql, sessionUid),
    events.penalties(sql, sessionUid),
    history.history(sql, sessionUid, base.startedAt),
  ]);
  if (result.length === 0) throw new Error(`session ${sessionUid} has no classification`);

  const lapAt = makeLapAt(base.raceStartTime, laps[result[0].userId]);
  const [collisions, retirements, overtakes, seasonRows] = await Promise.all([
    events.collisions(sql, sessionUid, lapAt),
    events.retirements(sql, sessionUid, lapAt),
    events.overtakes(sql, sessionUid, lapAt),
    history.season(sql, sessionUid, base.seasonLink, base.startedAt),
  ]);
  for (const e of base.safetyCarEvents) e.lap = lapAt(e.time);

  return {
    meta: base,
    drivers,
    result,
    quali,
    sprint,
    lapPositions,
    laps,
    collisions,
    penalties,
    retirements,
    overtakes,
    fastest,
    trackId,
    history: hist,
    season: seasonRows,
  };
}
