import type { Sql } from "@f1/db";

/**
 * Reads one weekend from the telemetry schema. Everything here is plain SQL over
 * the tables the listener writes; turning the rows into sentences is `facts.ts`.
 */

const RACE_TYPES = ["RACE", "RACE_2", "RACE_3"];
const SPRINT_TYPE = "SPRINT_RACE";
/** The sessions that count towards the championship. */
const SCORING_TYPES = [...RACE_TYPES, SPRINT_TYPE];

export type SessionKind = "qualifying" | "sprint-qualifying" | "sprint" | "race";

export interface WeekendSession {
  session_uid: string;
  session_type: string;
  kind: SessionKind;
  start: Date;
  season_link: string | null;
  track_id: number;
  track_name: string;
  country: string;
  total_laps: number;
}

export interface ClassRow {
  driver: string;
  team: string | null;
  position: number;
  grid: number | null;
  laps: number;
  pit_stops: number | null;
  status: string;
  reason: string | null;
  best_lap_ms: number | null;
  total_time: number | null;
  penalty_seconds: number;
}

export interface CollisionEvent {
  at: number;
  a: string;
  b: string;
  severity: number | null;
}

export interface RetirementEvent {
  at: number;
  driver: string;
  reason: string;
}

export interface PenaltyEvent {
  driver: string;
  penalty_type: string;
  infringement: string;
  seconds: number | null;
  lap: number | null;
}

export interface SessionData {
  session: WeekendSession;
  rows: ClassRow[];
  collisions: CollisionEvent[];
  retirements: RetirementEvent[];
  penalties: PenaltyEvent[];
}

/** One driver's result in one championship session, from any weekend of the season. */
export interface SeasonRow {
  weekend_link: string;
  session_type: string;
  start: Date;
  driver: string;
  position: number;
  status: string;
}

export interface CollisionHistory {
  driver: string;
  collisions: number;
  weekends: number;
}

export interface TrackWinner {
  start: Date;
  driver: string;
}

export interface WeekendData {
  weekendLink: string;
  sessions: SessionData[];
  seasonRows: SeasonRow[];
  collisionHistory: CollisionHistory[];
  trackWinners: TrackWinner[];
}

export function kindOf(sessionType: string): SessionKind | null {
  if (sessionType === SPRINT_TYPE) return "sprint";
  if (RACE_TYPES.includes(sessionType)) return "race";
  if (sessionType.includes("SHOOTOUT")) return "sprint-qualifying";
  if (sessionType.includes("QUALIFYING")) return "qualifying";
  return null;
}

/** Latest session of each kind that has a classification (a restarted session leaves earlier ones behind). */
export function pickSessions(rows: Omit<WeekendSession, "kind">[]): WeekendSession[] {
  const latest = new Map<SessionKind, WeekendSession>();
  for (const r of rows) {
    const kind = kindOf(r.session_type);
    if (!kind) continue;
    const current = latest.get(kind);
    if (!current || new Date(r.start) > new Date(current.start)) latest.set(kind, { ...r, kind });
  }
  return [...latest.values()].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
}

/** Mid-session restarts and 0 positions (not classified) sort last. */
export function orderRows(rows: ClassRow[]): ClassRow[] {
  return [...rows].sort((a, b) => (a.position || 99) - (b.position || 99));
}

async function sessionsOf(sql: Sql, weekendLink: string): Promise<WeekendSession[]> {
  const rows = await sql<Omit<WeekendSession, "kind">[]>`
    SELECT s.session_uid, s.session_type, s.session_start_utc AS start, s.season_link, s.track_id,
           s.total_laps, t.display_name AS track_name, t.country
      FROM telemetry.sessions s
      JOIN telemetry.tracks t ON t.track_id = s.track_id
     WHERE s.weekend_link = ${weekendLink}
       AND (EXISTS (SELECT 1 FROM telemetry.race_classification rc WHERE rc.session_uid = s.session_uid)
         OR EXISTS (SELECT 1 FROM telemetry.qualifying_classification qc WHERE qc.session_uid = s.session_uid))
  `;
  return pickSessions(rows);
}

async function classification(sql: Sql, session: WeekendSession): Promise<ClassRow[]> {
  if (session.kind === "race" || session.kind === "sprint") {
    return orderRows(
      await sql<ClassRow[]>`
        SELECT u.driver_name AS driver, tm.display_name AS team, rc.position, rc.grid_position AS grid,
               rc.num_laps AS laps, rc.num_pit_stops AS pit_stops, rc.result_status AS status,
               rc.result_reason AS reason, rc.best_lap_time_ms AS best_lap_ms,
               rc.total_race_time AS total_time, COALESCE(rc.penalties_time, 0) AS penalty_seconds
          FROM telemetry.race_classification rc
          JOIN identity.users u ON u.id = rc.user_id
          LEFT JOIN telemetry.entries e ON e.session_uid = rc.session_uid AND e.user_id = rc.user_id
          LEFT JOIN telemetry.teams tm ON tm.team_id = e.team_id
         WHERE rc.session_uid = ${session.session_uid}
      `
    );
  }
  return orderRows(
    await sql<ClassRow[]>`
      SELECT u.driver_name AS driver, tm.display_name AS team, qc.position, NULL::int AS grid,
             qc.num_laps AS laps, NULL::int AS pit_stops, qc.result_status AS status,
             qc.result_reason AS reason, qc.best_lap_time_ms AS best_lap_ms,
             NULL::float AS total_time, COALESCE(qc.penalties_time, 0) AS penalty_seconds
        FROM telemetry.qualifying_classification qc
        JOIN identity.users u ON u.id = qc.user_id
        LEFT JOIN telemetry.entries e ON e.session_uid = qc.session_uid AND e.user_id = qc.user_id
        LEFT JOIN telemetry.teams tm ON tm.team_id = e.team_id
       WHERE qc.session_uid = ${session.session_uid}
    `
  );
}

async function events(sql: Sql, uid: string) {
  const collisions = await sql<CollisionEvent[]>`
    SELECT c.session_time AS at, ua.driver_name AS a, ub.driver_name AS b, c.severity
      FROM telemetry.events_collisions c
      JOIN identity.users ua ON ua.id = c.user1_id
      JOIN identity.users ub ON ub.id = c.user2_id
     WHERE c.session_uid = ${uid}
     ORDER BY c.session_time
  `;
  const retirements = await sql<RetirementEvent[]>`
    SELECT r.session_time AS at, u.driver_name AS driver, r.reason
      FROM telemetry.events_retirements r
      JOIN identity.users u ON u.id = r.user_id
     WHERE r.session_uid = ${uid}
     ORDER BY r.session_time
  `;
  const penalties = await sql<PenaltyEvent[]>`
    SELECT u.driver_name AS driver, p.penalty_type, p.infringement_type AS infringement,
           p.time_seconds AS seconds, p.lap_num AS lap
      FROM telemetry.events_penalties p
      JOIN identity.users u ON u.id = p.user_id
     WHERE p.session_uid = ${uid}
     ORDER BY p.session_time
  `;
  return { collisions, retirements, penalties };
}

export async function loadWeekend(sql: Sql, weekendLink: string): Promise<WeekendData> {
  const sessions = await sessionsOf(sql, weekendLink);
  const race = sessions.find((s) => s.kind === "race");
  if (!race) throw new Error(`Weekend ${weekendLink} has no classified race`);

  const data: SessionData[] = [];
  for (const session of sessions) {
    const rows = await classification(sql, session);
    const noEvents = session.kind === "qualifying" || session.kind === "sprint-qualifying";
    const ev = noEvents ? { collisions: [], retirements: [], penalties: [] } : await events(sql, session.session_uid);
    data.push({ session, rows, ...ev });
  }

  const start = new Date(race.start).toISOString();
  const seasonRows = await sql<SeasonRow[]>`
    WITH latest AS (
      SELECT DISTINCT ON (s.weekend_link, s.session_type)
             s.session_uid, s.weekend_link, s.session_type, s.session_start_utc
        FROM telemetry.sessions s
       WHERE s.session_type IN ('RACE', 'RACE_2', 'RACE_3', 'SPRINT_RACE')
         AND s.season_link IS NOT DISTINCT FROM ${race.season_link}::varchar
         AND s.session_start_utc <= ${start}::timestamptz
         AND EXISTS (SELECT 1 FROM telemetry.race_classification rc WHERE rc.session_uid = s.session_uid)
       ORDER BY s.weekend_link, s.session_type, s.session_start_utc DESC
    )
    SELECT l.weekend_link, l.session_type, l.session_start_utc AS start, u.driver_name AS driver,
           rc.position, rc.result_status AS status
      FROM latest l
      JOIN telemetry.race_classification rc ON rc.session_uid = l.session_uid
      JOIN identity.users u ON u.id = rc.user_id
  `;

  const collisionHistory = await sql<CollisionHistory[]>`
    WITH involved AS (
      SELECT session_uid, overall_frame_identifier AS frame, user1_id AS uid FROM telemetry.events_collisions
      UNION ALL
      SELECT session_uid, overall_frame_identifier, user2_id FROM telemetry.events_collisions
    )
    SELECT u.driver_name AS driver,
           count(DISTINCT (i.session_uid, i.frame))::int AS collisions,
           count(DISTINCT s.weekend_link)::int AS weekends
      FROM involved i
      JOIN telemetry.sessions s ON s.session_uid = i.session_uid
      JOIN identity.users u ON u.id = i.uid
     WHERE s.session_type IN ('RACE', 'RACE_2', 'RACE_3', 'SPRINT_RACE')
       AND s.weekend_link <> ${weekendLink}
       AND s.session_start_utc < ${start}::timestamptz
     GROUP BY u.driver_name
  `;

  const trackWinners = await sql<TrackWinner[]>`
    SELECT s.session_start_utc AS start, u.driver_name AS driver
      FROM telemetry.sessions s
      JOIN telemetry.race_classification rc ON rc.session_uid = s.session_uid AND rc.position = 1
      JOIN identity.users u ON u.id = rc.user_id
     WHERE s.track_id = ${race.track_id}
       AND s.session_type = 'RACE'
       AND s.weekend_link <> ${weekendLink}
       AND s.session_start_utc < ${start}::timestamptz
     ORDER BY s.session_start_utc DESC
     LIMIT 3
  `;

  return { weekendLink, sessions: data, seasonRows, collisionHistory, trackWinners };
}
