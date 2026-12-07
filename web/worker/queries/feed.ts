import {
  displayEnum,
  formatLapTime,
  type FastestLapEventRow,
  type PenaltyEventRow,
  type RaceControlEventRow,
  type RetirementEventRow,
  type Sql,
} from "@f1/db";
import type { FeedChip, FeedIcon, FeedItem, FeedKind } from "../../shared/feed";

const FEED_LIMIT = 40;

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
           u.driver_name, t.name AS team_name, ou.driver_name AS other_driver_name,
           p.penalty_type, p.infringement_type, p.time_seconds, p.lap_num, p.places_gained
      FROM telemetry.events_penalties p
      JOIN identity.users u        ON u.id = p.user_id
      LEFT JOIN identity.users ou  ON ou.id = p.other_user_id
      LEFT JOIN telemetry.entries e ON e.session_uid = p.session_uid AND e.user_id = p.user_id
      LEFT JOIN telemetry.teams t   ON t.team_id = e.team_id
     WHERE p.session_uid = ${sessionUid}
     ORDER BY p.overall_frame_identifier DESC
     LIMIT ${FEED_LIMIT}
  `;
}

export function retirementEvents(sql: Sql, sessionUid: string) {
  return sql<RetirementEventRow[]>`
    SELECT r.overall_frame_identifier, r.session_time, u.driver_name, t.name AS team_name, r.reason
      FROM telemetry.events_retirements r
      JOIN identity.users u ON u.id = r.user_id
      LEFT JOIN telemetry.entries e ON e.session_uid = r.session_uid AND e.user_id = r.user_id
      LEFT JOIN telemetry.teams t   ON t.team_id = e.team_id
     WHERE r.session_uid = ${sessionUid}
     ORDER BY r.overall_frame_identifier DESC
     LIMIT ${FEED_LIMIT}
  `;
}

export function fastestLapEvents(sql: Sql, sessionUid: string) {
  return sql<FastestLapEventRow[]>`
    SELECT f.overall_frame_identifier, f.session_time, u.driver_name, t.name AS team_name, f.lap_time
      FROM telemetry.events_fastest_laps f
      JOIN identity.users u ON u.id = f.user_id
      LEFT JOIN telemetry.entries e ON e.session_uid = f.session_uid AND e.user_id = f.user_id
      LEFT JOIN telemetry.teams t   ON t.team_id = e.team_id
     WHERE f.session_uid = ${sessionUid}
     ORDER BY f.overall_frame_identifier DESC
     LIMIT ${FEED_LIMIT}
  `;
}

interface Label {
  headline: string;
  detail?: string;
}

/** Every InfringementType member (listener/enums/infringement_type.py), split into what happened and how. */
const INFRINGEMENT_LABEL: Record<string, Label> = {
  BLOCKING_BY_SLOW_DRIVING: { headline: "Blocking", detail: "driving slowly" },
  BLOCKING_BY_WRONG_WAY_DRIVING: { headline: "Blocking", detail: "driving the wrong way" },
  REVERSING_OFF_THE_START_LINE: { headline: "Reversed off the start line" },
  BIG_COLLISION: { headline: "Collision", detail: "caused a big collision" },
  SMALL_COLLISION: { headline: "Collision", detail: "caused a minor collision" },
  COLLISION_FAILED_TO_HAND_BACK_POSITION_SINGLE: {
    headline: "Collision",
    detail: "failed to hand back a position",
  },
  COLLISION_FAILED_TO_HAND_BACK_POSITION_MULTIPLE: {
    headline: "Collision",
    detail: "failed to hand back multiple positions",
  },
  CORNER_CUTTING_GAINED_TIME: { headline: "Corner cutting", detail: "gained time" },
  CORNER_CUTTING_OVERTAKE_SINGLE: { headline: "Corner cutting", detail: "to overtake" },
  CORNER_CUTTING_OVERTAKE_MULTIPLE: { headline: "Corner cutting", detail: "to overtake multiple cars" },
  CROSSED_PIT_EXIT_LANE: { headline: "Crossed the pit exit line" },
  IGNORING_BLUE_FLAGS: { headline: "Ignored blue flags" },
  IGNORING_YELLOW_FLAGS: { headline: "Ignored yellow flags" },
  IGNORING_DRIVE_THROUGH: { headline: "Ignored a drive-through" },
  TOO_MANY_DRIVE_THROUGHS: { headline: "Too many drive-throughs" },
  DRIVE_THROUGH_REMINDER_SERVE_WITHIN_N_LAPS: { headline: "Drive-through reminder", detail: "serve within N laps" },
  DRIVE_THROUGH_REMINDER_SERVE_THIS_LAP: { headline: "Drive-through reminder", detail: "serve this lap" },
  PIT_LANE_SPEEDING: { headline: "Pit lane speeding" },
  PARKED_FOR_TOO_LONG: { headline: "Parked for too long" },
  IGNORING_TYRE_REGULATIONS: { headline: "Ignored tyre regulations" },
  TOO_MANY_PENALTIES: { headline: "Too many penalties" },
  MULTIPLE_WARNINGS: { headline: "Multiple warnings" },
  APPROACHING_DISQUALIFICATION: { headline: "Approaching disqualification" },
  TYRE_REGULATIONS_SELECT_SINGLE: { headline: "Tyre regulations", detail: "not followed" },
  TYRE_REGULATIONS_SELECT_MULTIPLE: { headline: "Tyre regulations", detail: "not followed on multiple sets" },
  LAP_INVALIDATED_CORNER_CUTTING: { headline: "Lap deleted", detail: "corner cutting" },
  LAP_INVALIDATED_RUNNING_WIDE: { headline: "Lap deleted", detail: "running wide" },
  CORNER_CUTTING_RAN_WIDE_GAINED_TIME_MINOR: {
    headline: "Corner cutting",
    detail: "ran wide, gained a small amount of time",
  },
  CORNER_CUTTING_RAN_WIDE_GAINED_TIME_SIGNIFICANT: {
    headline: "Corner cutting",
    detail: "ran wide, gained a significant amount of time",
  },
  CORNER_CUTTING_RAN_WIDE_GAINED_TIME_EXTREME: {
    headline: "Corner cutting",
    detail: "ran wide, gained an extreme amount of time",
  },
  LAP_INVALIDATED_WALL_RIDING: { headline: "Lap deleted", detail: "wall riding" },
  LAP_INVALIDATED_FLASHBACK_USED: { headline: "Lap deleted", detail: "flashback used" },
  LAP_INVALIDATED_RESET_TO_TRACK: { headline: "Lap deleted", detail: "reset to track" },
  BLOCKING_THE_PITLANE: { headline: "Blocking the pit lane" },
  JUMP_START: { headline: "Jump start" },
  SAFETY_CAR_TO_CAR_COLLISION: { headline: "Collision", detail: "with the safety car" },
  SAFETY_CAR_ILLEGAL_OVERTAKE: { headline: "Illegal overtake", detail: "under safety car" },
  SAFETY_CAR_EXCEEDING_ALLOWED_PACE: { headline: "Safety car", detail: "exceeded the allowed pace" },
  VIRTUAL_SAFETY_CAR_EXCEEDING_ALLOWED_PACE: {
    headline: "Virtual safety car",
    detail: "exceeded the allowed pace",
  },
  FORMATION_LAP_BELOW_ALLOWED_SPEED: { headline: "Formation lap", detail: "below the allowed pace" },
  FORMATION_LAP_PARKING: { headline: "Formation lap", detail: "parked" },
  RETIRED_MECHANICAL_FAILURE: { headline: "Retired", detail: "mechanical failure" },
  RETIRED_TERMINALLY_DAMAGED: { headline: "Retired", detail: "terminal damage" },
  SAFETY_CAR_FALLING_TOO_FAR_BACK: { headline: "Safety car", detail: "fell too far back" },
  BLACK_FLAG_TIMER: { headline: "Black flag timer" },
  UNSERVED_STOP_GO_PENALTY: { headline: "Unserved stop-go" },
  UNSERVED_DRIVE_THROUGH_PENALTY: { headline: "Unserved drive-through" },
  ENGINE_COMPONENT_CHANGE: { headline: "Engine component change" },
  GEARBOX_CHANGE: { headline: "Gearbox change" },
  PARC_FERME_CHANGE: { headline: "Parc fermé change" },
  LEAGUE_GRID_PENALTY: { headline: "League grid penalty" },
  RETRY_PENALTY: { headline: "Retry penalty" },
  ILLEGAL_TIME_GAIN: { headline: "Illegal time gain" },
  MANDATORY_PITSTOP: { headline: "Mandatory pit stop" },
  ATTRIBUTE_ASSIGNED: { headline: "Attribute assigned" },
};

function infringementLabel(infringementType: string): Label {
  return INFRINGEMENT_LABEL[infringementType] ?? { headline: displayEnum(infringementType) };
}

const LAP_INVALIDATED = new Set([
  "THIS_LAP_INVALIDATED",
  "THIS_AND_NEXT_LAP_INVALIDATED",
  "THIS_LAP_INVALIDATED_WITHOUT_REASON",
  "THIS_AND_NEXT_LAP_INVALIDATED_WITHOUT_REASON",
  "THIS_AND_PREVIOUS_LAP_INVALIDATED",
  "THIS_AND_PREVIOUS_LAP_INVALIDATED_WITHOUT_REASON",
]);

/**
 * The penalty type is the chip, not part of the sentence. An unmapped member
 * (a game patch adding one) degrades to its own name rather than throwing.
 */
export function penaltyChip(row: Pick<PenaltyEventRow, "penalty_type" | "time_seconds" | "places_gained">): FeedChip {
  const type = row.penalty_type;
  if (LAP_INVALIDATED.has(type)) return { label: "LAP DELETED", tone: "grey" };
  switch (type) {
    case "WARNING":
    case "TYRE_REGULATIONS":
      return { label: "WARNING", tone: "grey" };
    case "TIME_PENALTY":
      return { label: row.time_seconds != null ? `+${row.time_seconds}s` : "TIME PENALTY", tone: "amber" };
    case "DRIVE_THROUGH":
    case "PENALTY_REMINDER":
      return { label: "DRIVE-THROUGH", tone: "red" };
    case "STOP_GO":
    case "PARKED_TOO_LONG_TIMER":
      return { label: "STOP & GO", tone: "red" };
    case "DISQUALIFIED":
    case "BLACK_FLAG_TIMER":
      return { label: "DSQ", tone: "red" };
    case "GRID_PENALTY":
    case "REMOVED_FROM_FORMATION_LAP":
      return {
        label: row.places_gained != null && row.places_gained > 0 ? `GRID +${row.places_gained}` : "GRID PENALTY",
        tone: "amber",
      };
    case "RETIRED":
      return { label: "DNF", tone: "grey" };
    default:
      return { label: displayEnum(type).toUpperCase(), tone: "grey" };
  }
}

function penaltyIcon(penaltyType: string): FeedIcon {
  if (penaltyType === "DISQUALIFIED" || penaltyType === "BLACK_FLAG_TIMER") return "flag-black";
  if (penaltyType === "RETIRED") return "none";
  return "flag-bw";
}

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

type RaceControlItem = Pick<FeedItem, "kind" | "icon" | "headline" | "detail" | "chip">;

function raceControlItem(row: RaceControlEventRow): RaceControlItem | null {
  const plain = (kind: FeedKind, icon: FeedIcon, headline: string, detail: string | null = null, chip: FeedChip | null = null) => ({
    kind,
    icon,
    headline,
    detail,
    chip,
  });
  switch (row.event_code) {
    case "SSTA":
      return plain("flag", "none", "Session started");
    case "SEND":
      return plain("flag", "flag-chequered", "Session ended");
    case "LGOT":
      return plain("lights", "lights", "Lights out");
    case "CHQF":
      return plain("flag", "flag-chequered", "Chequered flag");
    case "RDFL":
      return plain("flag", "flag-red", "Red flag", null, { label: "RED FLAG", tone: "red" });
    case "DRSE":
      return plain("drs", "none", "DRS enabled");
    case "DRSD":
      return plain(
        "drs",
        "none",
        "DRS disabled",
        row.drs_disabled_reason ? displayEnum(row.drs_disabled_reason).toLowerCase() : null
      );
    case "OVEN":
      return plain("drs", "boost", "Overtake mode enabled", null, { label: "OVERTAKE", tone: "green" });
    case "OVDI":
      return plain("drs", "boost", "Overtake mode disabled");
    case "STLG":
      return plain("lights", "lights", "Start lights", row.num_lights != null ? `${row.num_lights}` : null);
    case "SCAR": {
      if (!row.safety_car_type || row.safety_car_type === "NONE") return null;
      const type = SAFETY_CAR_TYPE_LABEL[row.safety_car_type] ?? displayEnum(row.safety_car_type);
      const event = row.safety_car_event_type
        ? (SAFETY_CAR_EVENT_LABEL[row.safety_car_event_type] ?? displayEnum(row.safety_car_event_type))
        : null;
      const virtual = row.safety_car_type === "VIRTUAL";
      return plain(
        "safety-car",
        row.safety_car_type === "FORMATION_LAP" ? "none" : virtual ? "board-vsc" : "board-sc",
        type,
        event,
        row.safety_car_type === "FORMATION_LAP" ? null : { label: virtual ? "VSC" : "SC", tone: "yellow" }
      );
    }
    default:
      return null;
  }
}

/**
 * Merges the four race-control-relevant event tables into one reverse-
 * chronological feed. Ordered by session time, then frame: the SEND row carries
 * a lower frame identifier than the frames before it, so frame order alone
 * lists the session's end below earlier events.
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
    const item = raceControlItem(row);
    if (item === null) continue;
    items.push({
      frame: row.overall_frame_identifier,
      sessionTime: row.session_time,
      lap: null,
      group: "race-control",
      driver: null,
      ...item,
    });
  }

  for (const row of penalties) {
    const label = infringementLabel(row.infringement_type);
    const detail = [label.detail, row.other_driver_name ? `with ${row.other_driver_name}` : null]
      .filter((p): p is string => p !== null && p !== undefined)
      .join(" ");
    items.push({
      frame: row.overall_frame_identifier,
      sessionTime: row.session_time,
      lap: row.lap_num,
      group: "stewarding",
      kind: "penalty",
      icon: penaltyIcon(row.penalty_type),
      driver: { name: row.driver_name, team: row.team_name ?? "" },
      headline: label.headline,
      detail: detail || null,
      chip: penaltyChip(row),
    });
  }

  for (const row of retirements) {
    // Retirements are only recorded once confirmed, so FINISHED here means the driver quit.
    const quit = row.reason === "FINISHED";
    items.push({
      frame: row.overall_frame_identifier,
      sessionTime: row.session_time,
      lap: null,
      group: "race-control",
      kind: "retirement",
      icon: "none",
      driver: { name: row.driver_name, team: row.team_name ?? "" },
      headline: quit ? "Left the session" : "Retired",
      detail: quit ? null : displayEnum(row.reason).toLowerCase(),
      chip: { label: "DNF", tone: "grey" },
    });
  }

  for (const row of fastestLaps) {
    items.push({
      frame: row.overall_frame_identifier,
      sessionTime: row.session_time,
      lap: null,
      group: "race-control",
      kind: "fastest-lap",
      icon: "stopwatch",
      driver: { name: row.driver_name, team: row.team_name ?? "" },
      headline: "Fastest lap",
      detail: formatLapTime(Math.round(row.lap_time * 1000)),
      chip: { label: "FASTEST", tone: "purple" },
    });
  }

  items.sort((a, b) => b.sessionTime - a.sessionTime || b.frame - a.frame);
  return items.slice(0, FEED_LIMIT);
}
