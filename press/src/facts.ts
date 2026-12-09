import { clock, gap, lapTime, plural, raceTime, slugify } from "./format";
import { pointsFor, scoresPoints, type PointsKind } from "./league";
import type { Fact, ResultRow, SessionResults, StandingRow, WeekendFacts } from "./types";
import type { ClassRow, SeasonRow, SessionData, WeekendData } from "./weekend";

const SESSION_LABEL = {
  qualifying: "Qualifying",
  "sprint-qualifying": "Sprint qualifying",
  sprint: "Sprint",
  race: "Race",
} as const;

const STATUS_LABEL: Record<string, string> = {
  DID_NOT_FINISH: "DNF",
  DISQUALIFIED: "DSQ",
  NOT_CLASSIFIED: "Not classified",
  RETIRED: "Retired",
};

function finished(row: ClassRow): boolean {
  return scoresPoints(row.status) && row.position > 0;
}

function pointsKind(kind: string): PointsKind | null {
  return kind === "race" ? "race" : kind === "sprint" ? "sprint" : null;
}

/** "+4.512s" behind the winner on the lead lap, "+1 lap" a lap down. */
function behindWinner(row: ClassRow, winner: ClassRow): string {
  if (row.laps < winner.laps) return `+${plural(winner.laps - row.laps, "lap")}`;
  if (row.total_time == null || winner.total_time == null) return "";
  return gap(Math.round((row.total_time - winner.total_time) * 1000));
}

function resultDetail(kind: string, row: ClassRow, leader: ClassRow | undefined): string {
  if (!finished(row)) return STATUS_LABEL[row.status] ?? row.status;
  if (kind === "qualifying" || kind === "sprint-qualifying") {
    return row.best_lap_ms ? lapTime(row.best_lap_ms) : "no time";
  }
  if (!leader || row === leader) return row.total_time ? raceTime(row.total_time) : "";
  return behindWinner(row, leader);
}

export function sessionResults(data: SessionData): SessionResults {
  const { session, rows } = data;
  const leader = rows.find((r) => r.position === 1);
  const kind = pointsKind(session.kind);
  return {
    session: SESSION_LABEL[session.kind],
    rows: rows.map(
      (r): ResultRow => ({
        position: r.position,
        driver: r.driver,
        team: r.team,
        detail: resultDetail(session.kind, r, leader),
        points: kind ? pointsFor(kind, r.position, r.status) : null,
      })
    ),
  };
}

interface Totals {
  points: number;
  wins: number;
}

function totalsOf(rows: SeasonRow[], excludeWeekend?: string): Map<string, Totals> {
  const totals = new Map<string, Totals>();
  for (const r of rows) {
    if (r.weekend_link === excludeWeekend) continue;
    const kind: PointsKind = r.session_type === "SPRINT_RACE" ? "sprint" : "race";
    const entry = totals.get(r.driver) ?? { points: 0, wins: 0 };
    entry.points += pointsFor(kind, r.position, r.status);
    if (kind === "race" && r.position === 1 && scoresPoints(r.status)) entry.wins += 1;
    totals.set(r.driver, entry);
  }
  return totals;
}

function rank(totals: Map<string, Totals>): { driver: string; points: number; wins: number }[] {
  return [...totals.entries()]
    .map(([driver, t]) => ({ driver, ...t }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.driver.localeCompare(b.driver));
}

export function standings(rows: SeasonRow[], weekendLink: string): { after: StandingRow[]; before: StandingRow[] } {
  const after = rank(totalsOf(rows));
  const before = rank(totalsOf(rows, weekendLink));
  const beforePosition = new Map(before.map((r, i) => [r.driver, i + 1]));
  return {
    after: after.map((r, i) => ({
      position: i + 1,
      driver: r.driver,
      points: r.points,
      change: (beforePosition.get(r.driver) ?? i + 1) - (i + 1),
    })),
    before: before.map((r, i) => ({ position: i + 1, driver: r.driver, points: r.points, change: 0 })),
  };
}

/** Collisions are logged once per car; one incident is the same pair within a few seconds. */
function incidents(data: SessionData) {
  const seen = new Set<string>();
  return data.collisions.filter((c) => {
    const key = `${[c.a, c.b].sort().join("|")}@${Math.round(c.at / 5)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

class FactList {
  readonly facts: Fact[] = [];
  add(text: string) {
    this.facts.push({ id: `f${this.facts.length + 1}`, text });
  }
}

function addGridFacts(list: FactList, data: SessionData) {
  const label = SESSION_LABEL[data.session.kind];
  const classified = data.rows.filter(finished);
  const first = classified[0];
  if (!first) return;
  for (const r of classified.slice(0, 10)) {
    const time = r.best_lap_ms ? lapTime(r.best_lap_ms) : "no time";
    const behind = first.best_lap_ms && r.best_lap_ms && r !== first ? `, ${gap(r.best_lap_ms - first.best_lap_ms)} off the pace` : "";
    list.add(`${label} P${r.position}: ${r.driver}${r.team ? ` (${r.team})` : ""}, ${time}${behind}.`);
  }
}

function addRaceFacts(list: FactList, data: SessionData) {
  const label = SESSION_LABEL[data.session.kind];
  const kind = pointsKind(data.session.kind);
  const winner = data.rows.find((r) => r.position === 1);
  for (const r of data.rows) {
    if (finished(r)) {
      const moved = r.grid ? r.grid - r.position : 0;
      const grid = r.grid ? `started P${r.grid}${moved > 0 ? `, gained ${plural(moved, "place")}` : moved < 0 ? `, lost ${plural(-moved, "place")}` : ""}` : "";
      const pits = r.pit_stops != null ? `${plural(r.pit_stops, "pit stop")}` : "";
      const penalty = r.penalty_seconds > 0 ? `${r.penalty_seconds}s of penalties` : "";
      const result = winner && r !== winner ? behindWinner(r, winner) : r.total_time ? raceTime(r.total_time) : "";
      const pts = kind ? `${pointsFor(kind, r.position, r.status)} points` : "";
      const parts = [result, grid, pits, penalty, pts].filter(Boolean).join(", ");
      list.add(`${label} P${r.position}: ${r.driver}${r.team ? ` (${r.team})` : ""}${parts ? `, ${parts}` : ""}.`);
    } else {
      const why = r.reason && r.reason !== "INVALID" ? ` (${r.reason.toLowerCase().replaceAll("_", " ")})` : "";
      list.add(`${label}: ${r.driver}${r.team ? ` (${r.team})` : ""} ${STATUS_LABEL[r.status] ?? r.status}${why}, completed ${plural(r.laps, "lap")}, started P${r.grid ?? "?"}.`);
    }
  }
  const fastest = data.rows.filter((r) => r.best_lap_ms).sort((a, b) => a.best_lap_ms! - b.best_lap_ms!)[0];
  if (fastest) list.add(`${label} fastest lap: ${fastest.driver}, ${lapTime(fastest.best_lap_ms!)}.`);
}

function addEventFacts(list: FactList, data: SessionData, history: Map<string, { collisions: number; weekends: number }>) {
  const label = SESSION_LABEL[data.session.kind];
  for (const c of incidents(data)) {
    const hard = c.severity === 2 ? " heavy" : c.severity === 1 ? " moderate" : "";
    list.add(`${label}${hard} contact between ${c.a} and ${c.b}, ${clock(c.at)} into the session.`);
  }
  for (const r of data.retirements) {
    list.add(`${label}: ${r.driver} retired, ${clock(r.at)} into the session (${r.reason.toLowerCase().replaceAll("_", " ")}).`);
  }
  for (const p of data.penalties) {
    const lap = p.lap != null ? ` on lap ${p.lap}` : "";
    const secs = p.seconds != null && p.seconds > 0 ? `, ${p.seconds}s` : "";
    list.add(`${label}: ${p.driver} received a ${p.penalty_type.toLowerCase().replaceAll("_", " ")} for ${p.infringement.toLowerCase().replaceAll("_", " ")}${lap}${secs}.`);
  }
  const involved = new Set([...incidents(data).flatMap((c) => [c.a, c.b])]);
  for (const driver of involved) {
    const h = history.get(driver);
    if (h && h.collisions >= 2) {
      list.add(`${driver} had been involved in ${plural(h.collisions, "earlier collision")} across ${plural(h.weekends, "previous weekend")} before this one.`);
    }
  }
}

export function buildFacts(data: WeekendData): WeekendFacts {
  const race = data.sessions.find((s) => s.session.kind === "race")!;
  const { session } = race;
  const list = new FactList();
  const date = new Date(session.start).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Copenhagen" });

  list.add(`The race was at ${session.track_name} in ${session.country} on ${date}, ${plural(session.total_laps, "lap")}.`);

  const history = new Map(data.collisionHistory.map((h) => [h.driver, h]));
  const results: SessionResults[] = [];
  for (const s of data.sessions) {
    results.push(sessionResults(s));
    if (s.session.kind === "qualifying" || s.session.kind === "sprint-qualifying") addGridFacts(list, s);
    else {
      addRaceFacts(list, s);
      addEventFacts(list, s, history);
    }
  }

  const { after, before } = standings(data.seasonRows, data.weekendLink);
  for (const r of after.slice(0, 6)) {
    const was = before.find((b) => b.driver === r.driver);
    const moved = r.change > 0 ? `, up ${plural(r.change, "place")}` : r.change < 0 ? `, down ${plural(-r.change, "place")}` : "";
    list.add(`Championship after this weekend: P${r.position} ${r.driver}, ${r.points} points${was ? ` (${was.points} before)` : ""}${moved}.`);
  }
  if (after.length > 1 && after[0].points > after[1].points) {
    list.add(`${after[0].driver} leads ${after[1].driver} by ${after[0].points - after[1].points} points.`);
  }

  const previousRounds = [...new Set(data.seasonRows.filter((r) => r.weekend_link !== data.weekendLink).map((r) => r.weekend_link))];
  if (previousRounds.length > 0) {
    const lastRound = previousRounds
      .map((w) => ({ w, start: Math.max(...data.seasonRows.filter((r) => r.weekend_link === w).map((r) => new Date(r.start).getTime())) }))
      .sort((a, b) => b.start - a.start)[0].w;
    const lastWinner = data.seasonRows.find((r) => r.weekend_link === lastRound && r.session_type !== "SPRINT_RACE" && r.position === 1);
    if (lastWinner) list.add(`${lastWinner.driver} won the previous round.`);
  }
  for (const w of data.trackWinners) {
    const when = new Date(w.start).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Europe/Copenhagen" });
    list.add(`${w.driver} won the league's race here in ${when}.`);
  }

  return {
    weekendLink: data.weekendLink,
    seasonLink: session.season_link,
    track: session.track_name,
    slug: `${slugify(session.track_name)}-${new Date(session.start).toISOString().slice(0, 10)}`,
    facts: list.facts,
    results,
    standings: after,
  };
}
