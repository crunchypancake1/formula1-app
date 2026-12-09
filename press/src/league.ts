/** League points per finishing position, first to last scoring place. Position 19 and below score nothing. */
const RACE_POINTS = [40, 33, 28, 24, 22, 20, 18, 16, 14, 12, 8, 7, 6, 5, 4, 3, 2, 1];

/** Not stated by the league yet; this is the usual 8-1 sprint scale. */
const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];

export type PointsKind = "race" | "sprint";

/** Only cars that took the flag (or were still running when the session ended) score. */
export function scoresPoints(resultStatus: string): boolean {
  return resultStatus === "FINISHED" || resultStatus === "ACTIVE";
}

export function pointsFor(kind: PointsKind, position: number, resultStatus: string): number {
  if (!scoresPoints(resultStatus) || position < 1) return 0;
  const table = kind === "race" ? RACE_POINTS : SPRINT_POINTS;
  return table[position - 1] ?? 0;
}
