import type { SessionRow, SessionTimelineRow, Sql } from "@f1/db";
import type { PageState } from "../shared/api";
import { latestSession } from "./queries/sessions";
import { latestTimeline } from "./queries/timeline";

/**
 * A session counts as "live" only while its timeline is still being written —
 * an old finished session must not linger on the dashboard looking active.
 * The listener samples session_timeline at packet rate (every frame), so a
 * gap this long only happens once the session has actually ended.
 */
export const LIVE_THRESHOLD_MS = 60_000;

/** How long a finished session stays on the page after its timeline goes quiet. */
export const FINISHED_VISIBLE_MS = 30 * 60_000;

export interface CurrentSession {
  session: SessionRow;
  timeline: SessionTimelineRow | null;
  state: Exclude<PageState, "none">;
}

/** True once the game has sent the session-ended (`SEND`) event. */
export async function sessionEnded(sql: Sql, sessionUid: string): Promise<boolean> {
  const rows = await sql<{ one: number }[]>`
    SELECT 1 AS one
      FROM telemetry.events_race_control
     WHERE session_uid = ${sessionUid} AND event_code = 'SEND'
     LIMIT 1
  `;
  return rows.length > 0;
}

/**
 * The session the pages should show, or null for "no session". Live while the
 * timeline is fresh; once `SEND` has arrived it is "ended" and stays visible
 * for `FINISHED_VISIBLE_MS` after the timeline's last row.
 */
export async function currentSession(sql: Sql, now = Date.now()): Promise<CurrentSession | null> {
  const session = await latestSession(sql);
  if (!session) return null;

  const timeline = await latestTimeline(sql, session.session_uid, session.session_start_utc);
  if (!timeline) return null;

  const age = now - timeline.timestamp.getTime();
  const fresh = age <= LIVE_THRESHOLD_MS;
  if (!fresh && age > FINISHED_VISIBLE_MS) return null;

  const ended = await sessionEnded(sql, session.session_uid);
  if (!fresh && !ended) return null;
  return { session, timeline, state: ended ? "ended" : "live" };
}
