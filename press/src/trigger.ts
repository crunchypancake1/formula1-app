import { connect } from "@f1/db";
import { hasArticle } from "./articles";
import type { PressEnv, RaceFinishedMessage } from "./env";
import { kindOf } from "./weekend";

/** A race older than this is not announced: the listener's startup pass re-announces old races it finds without a classification. */
const MAX_AGE_MS = 3 * 24 * 3600 * 1000;

/** Instance ids allow letters, digits, - and _ (max 100 chars); one per weekend, so a restarted race never starts a second article. */
export function instanceId(weekendLink: string): string {
  return `weekend-${weekendLink.replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 100);
}

export type TriggerOutcome = "started" | "duplicate" | "ignored";

export async function handleRaceFinished(env: PressEnv, message: RaceFinishedMessage, now = Date.now()): Promise<TriggerOutcome> {
  const sql = connect(env);
  try {
    const rows = await sql<{ weekend_link: string; session_type: string; start: Date }[]>`
      SELECT weekend_link, session_type, session_start_utc AS start
        FROM telemetry.sessions
       WHERE session_uid = ${message.session_uid}
    `;
    const session = rows[0];
    if (!session || kindOf(session.session_type) !== "race") return "ignored";
    if (now - new Date(session.start).getTime() > MAX_AGE_MS) return "ignored";
    if (await hasArticle(sql, session.weekend_link)) return "duplicate";

    try {
      await env.RACE_ARTICLE.create({ id: instanceId(session.weekend_link), params: { weekendLink: session.weekend_link } });
      return "started";
    } catch (e) {
      if (e instanceof Error && e.message.includes("(instance.already_exists)")) return "duplicate";
      throw e;
    }
  } finally {
    await sql.end();
  }
}
