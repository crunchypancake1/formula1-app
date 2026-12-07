import type { BoardRow, MeState, SessionKind } from "./board";
import type { Classification, ClassificationRow } from "./classification";
import type { FeedItem } from "./feed";

export type PageState = "none" | "live" | "ended";

export interface SessionInfo {
  session_uid: string;
  session_type: string;
  track_id: number;
  total_laps: number | null;
}

export interface TrackInfo {
  name: string;
  display_name: string;
  country: string;
  track_length: number | null;
}

export interface TimelineInfo {
  session_time_left: number | null;
  total_laps: number | null;
  weather_state: string;
  weather_track_temp: number;
  weather_air_temp: number;
  safety_car_status: string;
  marshal_zone_flags: string[] | null;
  game_paused: boolean | null;
}

export interface YouInfo {
  userId: number;
  driverName: string;
}

export interface LiveResponse {
  state: PageState;
  error?: string;
  session?: SessionInfo;
  track?: TrackInfo | null;
  timeline?: TimelineInfo | null;
  kind?: SessionKind;
  /** Rows kept above the line in qualifying segments that eliminate drivers. */
  cutoff?: number | null;
  board?: BoardRow[];
  currentLap?: number | null;
  feed?: FeedItem[];
  you?: YouInfo | null;
  classification?: Classification | null;
}

export interface TyreSetInfo {
  set_index: number;
  visual_compound: string;
  actual_compound: string;
  wear: number;
  life_span: number;
  usable_life: number;
  lap_delta_time_ms: number;
  fitted: boolean;
  lap_number: number;
}

export interface TyreWear {
  tyres_wear_rl: number | null;
  tyres_wear_rr: number | null;
  tyres_wear_fl: number | null;
  tyres_wear_fr: number | null;
}

/** How an earlier qualifying segment ended for the viewer. */
export interface EliminatedInfo {
  segment: string;
  position: number | null;
  best_lap_time_ms: number | null;
}

export interface MeResponse {
  state: PageState;
  error?: string;
  /** False when the viewer could not be matched to a driver in this session. */
  resolved?: boolean;
  driverName?: string;
  session?: SessionInfo;
  timeline?: TimelineInfo | null;
  kind?: SessionKind;
  me?: BoardRow;
  meState?: MeState;
  ahead?: BoardRow | null;
  behind?: BoardRow | null;
  totalLaps?: number | null;
  currentLap?: number | null;
  telemetryPublic?: boolean;
  tyreSets?: TyreSetInfo[];
  damage?: TyreWear | null;
  /** Set with `meState: "eliminated"`. */
  eliminated?: EliminatedInfo | null;
  /** The viewer's line in the classification once the session is over. */
  result?: ClassificationRow | null;
  resultSource?: Classification["source"] | null;
}

export interface PositionsResponse {
  live: boolean;
  sessionUid?: string;
  positions?: {
    user_id: number;
    lap_distance: number | null;
    speed: number | null;
    position: number | null;
    pit_status: string | null;
    result_status: string | null;
  }[];
}
