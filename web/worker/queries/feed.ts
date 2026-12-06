import {
  displayEnum,
  formatLapTime,
  type FastestLapEventRow,
  type PenaltyEventRow,
  type RaceControlEventRow,
  type RetirementEventRow,
  type Sql,
} from "@f1/db";

const FEED_LIMIT = 30;

export function raceControlEvents(sql: Sql, sessionUid: string) {
  return sql<RaceControlEventRow[]>`
    SELECT overall_frame_identifier, session_time, event_code,
           safety_car_type, safety_car_event_type, num_lights, drs_disabled_reason
      FROM telemetry.events_race_control
     WHERE session_uid = ${sessionUid}
     ORDER BY overall_frame_identifier DESC
     LIMIT ${FEED_LIMIT}
  `;
}

export function penaltyEvents(sql: Sql, sessionUid: string) {
  return sql<PenaltyEventRow[]>`
    SELECT p.overall_frame_identifier, p.session_time,
           u.driver_name, ou.driver_name AS other_driver_name,
           p.penalty_type, p.infringement_type, p.time_seconds
      FROM telemetry.events_penalties p
      JOIN identity.users u        ON u.id = p.user_id
      LEFT JOIN identity.users ou  ON ou.id = p.other_user_id
     WHERE p.session_uid = ${sessionUid}
     ORDER BY p.overall_frame_identifier DESC
     LIMIT ${FEED_LIMIT}
  `;
}

export function retirementEvents(sql: Sql, sessionUid: string) {
  return sql<RetirementEventRow[]>`
    SELECT r.overall_frame_identifier, r.session_time, u.driver_name, r.reason
      FROM telemetry.events_retirements r
      JOIN identity.users u ON u.id = r.user_id
     WHERE r.session_uid = ${sessionUid}
     ORDER BY r.overall_frame_identifier DESC
     LIMIT ${FEED_LIMIT}
  `;
}

export function fastestLapEvents(sql: Sql, sessionUid: string) {
  return sql<FastestLapEventRow[]>`
    SELECT f.overall_frame_identifier, f.session_time, u.driver_name, f.lap_time
      FROM telemetry.events_fastest_laps f
      JOIN identity.users u ON u.id = f.user_id
     WHERE f.session_uid = ${sessionUid}
     ORDER BY f.overall_frame_identifier DESC
     LIMIT ${FEED_LIMIT}
  `;
}

export type FeedKind =
  | "flag"
  | "lights"
  | "drs"
  | "safety-car"
  | "penalty"
  | "retirement"
  | "fastest-lap";

export type FeedIcon =
  | "flag-chequered"
  | "flag-red"
  | "flag-yellow"
  | "lights"
  | "drs"
  | "safety-car"
  | "lap-invalid"
  | "time-penalty"
  | "drive-through"
  | "stop-go"
  | "warning"
  | "disqualified"
  | "grid-penalty"
  | "retirement"
  | "fastest-lap";

export interface FeedItem {
  frame: number;
  sessionTime: number;
  kind: FeedKind;
  icon: FeedIcon;
  message: string;
}

/** Sentence-case prose for every InfringementType member (listener/enums/infringement_type.py). */
const INFRINGEMENT_LABEL: Record<string, string> = {
  BLOCKING_BY_SLOW_DRIVING: "Blocking by slow driving",
  BLOCKING_BY_WRONG_WAY_DRIVING: "Blocking by driving the wrong way",
  REVERSING_OFF_THE_START_LINE: "Reversed off the start line",
  BIG_COLLISION: "Causing a collision",
  SMALL_COLLISION: "Causing a minor collision",
  COLLISION_FAILED_TO_HAND_BACK_POSITION_SINGLE: "Failed to hand back a position after a collision",
  COLLISION_FAILED_TO_HAND_BACK_POSITION_MULTIPLE:
    "Failed to hand back multiple positions after a collision",
  CORNER_CUTTING_GAINED_TIME: "Corner cutting, gained time",
  CORNER_CUTTING_OVERTAKE_SINGLE: "Corner cutting to overtake",
  CORNER_CUTTING_OVERTAKE_MULTIPLE: "Corner cutting to overtake multiple cars",
  CROSSED_PIT_EXIT_LANE: "Crossed the pit exit lane",
  IGNORING_BLUE_FLAGS: "Ignored blue flags",
  IGNORING_YELLOW_FLAGS: "Ignored yellow flags",
  IGNORING_DRIVE_THROUGH: "Ignored a drive-through penalty",
  TOO_MANY_DRIVE_THROUGHS: "Too many drive-through penalties",
  DRIVE_THROUGH_REMINDER_SERVE_WITHIN_N_LAPS: "Drive-through reminder — serve within N laps",
  DRIVE_THROUGH_REMINDER_SERVE_THIS_LAP: "Drive-through reminder — serve this lap",
  PIT_LANE_SPEEDING: "Speeding in the pit lane",
  PARKED_FOR_TOO_LONG: "Parked for too long",
  IGNORING_TYRE_REGULATIONS: "Ignored tyre regulations",
  TOO_MANY_PENALTIES: "Too many penalties",
  MULTIPLE_WARNINGS: "Multiple warnings",
  APPROACHING_DISQUALIFICATION: "Approaching disqualification",
  TYRE_REGULATIONS_SELECT_SINGLE: "Tyre regulations not followed",
  TYRE_REGULATIONS_SELECT_MULTIPLE: "Tyre regulations not followed on multiple sets",
  LAP_INVALIDATED_CORNER_CUTTING: "Lap invalidated — corner cutting",
  LAP_INVALIDATED_RUNNING_WIDE: "Lap invalidated — running wide",
  CORNER_CUTTING_RAN_WIDE_GAINED_TIME_MINOR: "Corner cutting, ran wide, gained a small amount of time",
  CORNER_CUTTING_RAN_WIDE_GAINED_TIME_SIGNIFICANT:
    "Corner cutting, ran wide, gained a significant amount of time",
  CORNER_CUTTING_RAN_WIDE_GAINED_TIME_EXTREME:
    "Corner cutting, ran wide, gained an extreme amount of time",
  LAP_INVALIDATED_WALL_RIDING: "Lap invalidated — wall riding",
  LAP_INVALIDATED_FLASHBACK_USED: "Lap invalidated — flashback used",
  LAP_INVALIDATED_RESET_TO_TRACK: "Lap invalidated — reset to track",
  BLOCKING_THE_PITLANE: "Blocking the pit lane",
  JUMP_START: "Jump start",
  SAFETY_CAR_TO_CAR_COLLISION: "Collision with the safety car",
  SAFETY_CAR_ILLEGAL_OVERTAKE: "Illegal overtake under safety car",
  SAFETY_CAR_EXCEEDING_ALLOWED_PACE: "Exceeded the safety car's allowed pace",
  VIRTUAL_SAFETY_CAR_EXCEEDING_ALLOWED_PACE: "Exceeded the virtual safety car's allowed pace",
  FORMATION_LAP_BELOW_ALLOWED_SPEED: "Below the allowed pace on the formation lap",
  FORMATION_LAP_PARKING: "Parked on the formation lap",
  RETIRED_MECHANICAL_FAILURE: "Retired — mechanical failure",
  RETIRED_TERMINALLY_DAMAGED: "Retired — terminal damage",
  SAFETY_CAR_FALLING_TOO_FAR_BACK: "Fell too far back under safety car",
  BLACK_FLAG_TIMER: "Black flag timer",
  UNSERVED_STOP_GO_PENALTY: "Unserved stop-go penalty",
  UNSERVED_DRIVE_THROUGH_PENALTY: "Unserved drive-through penalty",
  ENGINE_COMPONENT_CHANGE: "Engine component change",
  GEARBOX_CHANGE: "Gearbox change",
  PARC_FERME_CHANGE: "Parc fermé change",
  LEAGUE_GRID_PENALTY: "League grid penalty",
  RETRY_PENALTY: "Retry penalty",
  ILLEGAL_TIME_GAIN: "Illegal time gain",
  MANDATORY_PITSTOP: "Mandatory pit stop",
  ATTRIBUTE_ASSIGNED: "Attribute assigned",
};

function infringementLabel(infringementType: string): string {
  return INFRINGEMENT_LABEL[infringementType] ?? displayEnum(infringementType);
}

/**
 * Folds the 18 PenaltyType members onto the small, symbolic feed icon set —
 * same principle as `safe_enum_name`: an unmapped member (a game patch adding
 * one) degrades to "warning" rather than throwing.
 */
function penaltyIcon(penaltyType: string): FeedIcon {
  switch (penaltyType) {
    case "THIS_LAP_INVALIDATED":
    case "THIS_AND_NEXT_LAP_INVALIDATED":
    case "THIS_LAP_INVALIDATED_WITHOUT_REASON":
    case "THIS_AND_NEXT_LAP_INVALIDATED_WITHOUT_REASON":
    case "THIS_AND_PREVIOUS_LAP_INVALIDATED":
    case "THIS_AND_PREVIOUS_LAP_INVALIDATED_WITHOUT_REASON":
      return "lap-invalid";
    case "TIME_PENALTY":
      return "time-penalty";
    case "DRIVE_THROUGH":
    case "PENALTY_REMINDER":
      return "drive-through";
    case "STOP_GO":
    case "PARKED_TOO_LONG_TIMER":
      return "stop-go";
    case "WARNING":
    case "TYRE_REGULATIONS":
      return "warning";
    case "DISQUALIFIED":
    case "BLACK_FLAG_TIMER":
      return "disqualified";
    case "GRID_PENALTY":
    case "REMOVED_FROM_FORMATION_LAP":
      return "grid-penalty";
    case "RETIRED":
      return "retirement";
    default:
      return "warning";
  }
}

const RACE_CONTROL_ICON: Record<string, FeedIcon> = {
  CHQF: "flag-chequered",
  RDFL: "flag-red",
  SCAR: "safety-car",
  STLG: "lights",
  LGOT: "lights",
  DRSE: "drs",
  DRSD: "drs",
  OVEN: "drs",
  OVDI: "drs",
};

const SAFETY_CAR_TYPE_LABEL: Record<string, string> = {
  FULL: "Safety Car",
  VIRTUAL: "Virtual Safety Car",
  FORMATION_LAP: "Formation Lap",
};

const SAFETY_CAR_EVENT_LABEL: Record<string, string> = {
  DEPLOYED: "deployed",
  RETURNING: "returning to the pits",
  RETURNED: "in the pit lane",
  RESUME_RACE: "in — racing resumes",
};

function raceControlMessage(row: RaceControlEventRow): string | null {
  switch (row.event_code) {
    case "SSTA":
      return "Session started";
    case "SEND":
      return "Session ended";
    case "LGOT":
      return "Lights out — session underway";
    case "CHQF":
      return "Chequered flag";
    case "RDFL":
      return "Red flag";
    case "DRSE":
      return "DRS enabled";
    case "DRSD":
      return row.drs_disabled_reason
        ? `DRS disabled — ${displayEnum(row.drs_disabled_reason)}`
        : "DRS disabled";
    case "OVEN":
      return "Overtake mode enabled";
    case "OVDI":
      return "Overtake mode disabled";
    case "STLG":
      return row.num_lights != null ? `Start lights: ${row.num_lights}` : "Start lights";
    case "SCAR": {
      if (!row.safety_car_type || row.safety_car_type === "NONE") return null;
      const type = SAFETY_CAR_TYPE_LABEL[row.safety_car_type] ?? displayEnum(row.safety_car_type);
      const event = row.safety_car_event_type
        ? (SAFETY_CAR_EVENT_LABEL[row.safety_car_event_type] ??
          displayEnum(row.safety_car_event_type))
        : "";
      return event ? `${type} ${event}` : type;
    }
    default:
      return null;
  }
}

function raceControlKind(row: RaceControlEventRow): FeedKind {
  if (row.event_code === "SCAR") return "safety-car";
  if (["DRSE", "DRSD", "OVEN", "OVDI"].includes(row.event_code)) return "drs";
  if (row.event_code === "STLG") return "lights";
  return "flag";
}

function penaltyMessage(row: PenaltyEventRow): string {
  const parts = [infringementLabel(row.infringement_type)];
  if (row.other_driver_name) parts.push(`with ${row.other_driver_name}`);
  const qualified = row.time_seconds != null ? `${row.time_seconds}s · ${parts.join(" · ")}` : parts.join(" · ");
  return `${row.driver_name} — ${qualified}`;
}

function fastestLapMessage(row: FastestLapEventRow): string {
  return `${row.driver_name} sets fastest lap — ${formatLapTime(Math.round(row.lap_time * 1000))}`;
}

/**
 * Merges the four race-control-relevant event tables into one reverse-
 * chronological feed with human-readable messages, ordered by
 * overall_frame_identifier (survives flashbacks, unlike session_time).
 *
 * Pure over its inputs so it can be tested without a database.
 */
export function buildFeed(
  raceControl: RaceControlEventRow[],
  penalties: PenaltyEventRow[],
  retirements: RetirementEventRow[],
  fastestLaps: FastestLapEventRow[]
): FeedItem[] {
  const items: FeedItem[] = [];

  for (const row of raceControl) {
    const message = raceControlMessage(row);
    if (message === null) continue;
    items.push({
      frame: row.overall_frame_identifier,
      sessionTime: row.session_time,
      kind: raceControlKind(row),
      icon: RACE_CONTROL_ICON[row.event_code] ?? "flag-yellow",
      message,
    });
  }

  for (const row of penalties) {
    items.push({
      frame: row.overall_frame_identifier,
      sessionTime: row.session_time,
      kind: "penalty",
      icon: penaltyIcon(row.penalty_type),
      message: penaltyMessage(row),
    });
  }

  for (const row of retirements) {
    items.push({
      frame: row.overall_frame_identifier,
      sessionTime: row.session_time,
      kind: "retirement",
      icon: "retirement",
      // Retirements are only recorded once confirmed, so FINISHED here means the driver quit.
      message:
        row.reason === "FINISHED"
          ? `${row.driver_name} left the session`
          : `${row.driver_name} has retired — ${displayEnum(row.reason)}`,
    });
  }

  for (const row of fastestLaps) {
    items.push({
      frame: row.overall_frame_identifier,
      sessionTime: row.session_time,
      kind: "fastest-lap",
      icon: "fastest-lap",
      message: fastestLapMessage(row),
    });
  }

  items.sort((a, b) => b.frame - a.frame);
  return items.slice(0, FEED_LIMIT);
}
