import {
  provisionalResults,
  qualifyingClassification,
  raceClassification,
  type ProvisionalResult,
  type QualifyingResult,
  type RaceResult,
  type SessionBest,
  type SessionRow,
  type Sql,
} from "@f1/db";
import { sessionBests } from "./laps";

export {
  readQualifyingClassification,
  readRaceClassification,
  type ProvisionalResult,
  type QualifyingResult,
  type RaceResult,
} from "@f1/db";

/**
 * Drivers who did not reach the flag. `result_reason` is the F1 26 addition that
 * says *why*; it is null on sessions recorded before the game started sending it,
 * so `result_status` stays the source of truth for whether they finished.
 */
export function nonFinishers(results: RaceResult[]): RaceResult[] {
  return results.filter((r) => r.result_status !== "FINISHED");
}

export interface ResultData {
  bests?: readonly SessionBest[];
  qualifying?: readonly QualifyingResult[];
  race?: readonly RaceResult[];
  /** Set when the game never sent a final classification. */
  provisional?: readonly ProvisionalResult[];
}

/** What a finished session's card shows; falls back to provisional standings without a classification. */
export async function resultDataFor(sql: Sql, session: SessionRow): Promise<ResultData> {
  const isRace = session.session_type.includes("RACE");
  const isQualifying =
    session.session_type.includes("QUALIFYING") || session.session_type.includes("SHOOTOUT");
  if (!isRace && !isQualifying) return { bests: await sessionBests(sql, session.session_uid) };

  const official = isRace
    ? { race: await raceClassification(sql, session.session_uid) }
    : { qualifying: await qualifyingClassification(sql, session.session_uid) };
  if ((official.race ?? official.qualifying ?? []).length > 0) return official;
  return { provisional: await provisionalResults(sql, session) };
}
