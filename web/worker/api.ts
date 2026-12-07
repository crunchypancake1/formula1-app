import type { SessionRow, SessionTimelineRow, Sql, TrackRow } from "@f1/db";
import {
  currentLapOf,
  QUALI_CUTOFFS,
  sessionKind,
  type BoardRow,
  type SessionKind,
} from "../shared/board";
import { buildBoard } from "./board";
import type { SessionInfo, TimelineInfo, TrackInfo } from "../shared/api";
import { eliminatedFrom, liveDrivers, previousSegment, type PreviousSegment } from "./queries/live";
import { trackById } from "./queries/tracks";

export function pickSession(s: SessionRow): SessionInfo {
  return { session_uid: s.session_uid, session_type: s.session_type, track_id: s.track_id, total_laps: s.total_laps };
}

export function pickTrack(t: TrackRow | null): TrackInfo | null {
  return t && { name: t.name, display_name: t.display_name, country: t.country, track_length: t.track_length };
}

export function pickTimeline(t: SessionTimelineRow | null): TimelineInfo | null {
  return (
    t && {
      session_time_left: t.session_time_left,
      total_laps: t.total_laps,
      weather_state: t.weather_state,
      weather_track_temp: t.weather_track_temp,
      weather_air_temp: t.weather_air_temp,
      safety_car_status: t.safety_car_status,
      marshal_zone_flags: t.marshal_zone_flags,
      game_paused: t.game_paused,
    }
  );
}

export interface BoardData {
  kind: SessionKind;
  track: TrackRow | null;
  board: BoardRow[];
  currentLap: number | null;
  /** Rows above the cutoff line in a qualifying segment that eliminates cars. */
  cutoff: number | null;
  /** The segment that decided who is still running, in qualifying segments after the first. */
  previous: PreviousSegment | null;
}

/** The ordered timing tower for a session, plus the track it runs on. */
export async function loadBoard(sql: Sql, session: SessionRow): Promise<BoardData> {
  const kind = sessionKind(session.session_type);
  const [track, drivers, previous] = await Promise.all([
    trackById(sql, session.track_id),
    liveDrivers(sql, session),
    kind === "qualifying" ? previousSegment(sql, session) : Promise.resolve(null),
  ]);

  const board = buildBoard(drivers, {
    kind,
    sessionType: session.session_type,
    trackLength: track?.track_length ?? null,
    eliminated: eliminatedFrom(previous),
  });

  const cutoff = kind === "qualifying" ? (QUALI_CUTOFFS[session.session_type] ?? null) : null;
  return { kind, track, board, currentLap: currentLapOf(board), cutoff, previous };
}
