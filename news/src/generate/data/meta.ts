import type { Sql } from "@f1/db";
import type { Meta } from "./types";

interface SessionRow {
  week: string;
  season: string | null;
  started: string;
  track_id: number;
  track: string;
  country: string;
  total_laps: number;
  session_type: string;
}

export async function meta(sql: Sql, sessionUid: string): Promise<(Meta & { trackId: number }) | null> {
  const [s] = await sql<SessionRow[]>`
    SELECT s.weekend_link AS week, s.season_link AS season, s.session_start_utc::text AS started,
           s.track_id, t.display_name AS track, t.country, s.total_laps, s.session_type
      FROM telemetry.sessions s
      JOIN telemetry.tracks t ON t.track_id = s.track_id
     WHERE s.session_uid = ${sessionUid}`;
  if (!s) return null;

  const [first] = await sql<{ weather_state: string }[]>`
    SELECT weather_state FROM telemetry.session_timeline
     WHERE session_uid = ${sessionUid} AND timestamp >= ${s.started}::timestamptz
     ORDER BY timestamp ASC LIMIT 1`;
  const [last] = await sql<
    { weather_state: string; sc: number | null; vsc: number | null; red: number | null }[]
  >`
    SELECT weather_state, num_safety_car_periods AS sc, num_virtual_safety_car_periods AS vsc,
           num_red_flag_periods AS red
      FROM telemetry.session_timeline
     WHERE session_uid = ${sessionUid} AND timestamp >= ${s.started}::timestamptz
     ORDER BY timestamp DESC LIMIT 1`;
  const [rain] = await sql<{ rained: boolean | null }[]>`
    SELECT bool_or(weather_state IN ('LIGHT_RAIN', 'HEAVY_RAIN', 'STORM')) AS rained
      FROM telemetry.session_timeline
     WHERE session_uid = ${sessionUid} AND timestamp >= ${s.started}::timestamptz`;

  const [lights] = await sql<{ session_time: number }[]>`
    SELECT session_time FROM telemetry.events_race_control
     WHERE session_uid = ${sessionUid} AND event_code = 'LGOT'
     ORDER BY overall_frame_identifier DESC LIMIT 1`;
  const deployments = await sql<{ session_time: number; safety_car_type: string | null }[]>`
    SELECT session_time, safety_car_type FROM telemetry.events_race_control
     WHERE session_uid = ${sessionUid} AND event_code = 'SCAR' AND safety_car_event_type = 'DEPLOYED'
       AND safety_car_type IN ('FULL', 'VIRTUAL')
     ORDER BY session_time`;
  const [src] = await sql<{ source: string }[]>`
    SELECT source FROM telemetry.race_classification
     WHERE session_uid = ${sessionUid} ORDER BY (source = 'game') DESC LIMIT 1`;

  return {
    sessionUid,
    weekendLink: s.week,
    seasonLink: s.season,
    startedAt: s.started,
    track: s.track,
    country: s.country,
    totalLaps: s.total_laps,
    sessionType: s.session_type,
    source: src?.source === "derived" ? "derived" : "game",
    startWeather: first?.weather_state ?? null,
    endWeather: last?.weather_state ?? null,
    rained: rain?.rained === true,
    safetyCars: last?.sc ?? 0,
    virtualSafetyCars: last?.vsc ?? 0,
    redFlags: last?.red ?? 0,
    // laps are filled in once the leader's lap times are known
    safetyCarEvents: deployments.map((d) => ({ kind: scLabel(d.safety_car_type), time: d.session_time, lap: null })),
    raceStartTime: lights?.session_time ?? null,
    trackId: s.track_id,
  };
}

function scLabel(type: string | null): string {
  return type === "VIRTUAL" ? "virtual safety car" : "safety car";
}
