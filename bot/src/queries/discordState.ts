import type { DiscordSessionMessageRow, Sql } from "@f1/db";

/** Pure over its query function so it can be tested without a database. */
export async function readSessionMessage(
  query: () => Promise<DiscordSessionMessageRow[]>
): Promise<DiscordSessionMessageRow | null> {
  const rows = await query();
  return rows.length > 0 ? rows[0] : null;
}

export async function readPendingSessionMessages(
  query: () => Promise<DiscordSessionMessageRow[]>
): Promise<DiscordSessionMessageRow[]> {
  return query();
}

export function sessionMessage(sql: Sql, sessionUid: string) {
  return readSessionMessage(
    () => sql<DiscordSessionMessageRow[]>`
      SELECT *
        FROM bot.discord_session_messages
       WHERE session_uid = ${sessionUid}
    `
  );
}

/** Cards still eligible for a finalize check — every unfinalized message tracked so far. */
export function pendingSessionMessages(sql: Sql) {
  return readPendingSessionMessages(
    () => sql<DiscordSessionMessageRow[]>`
      SELECT *
        FROM bot.discord_session_messages
       WHERE finalized_at IS NULL
    `
  );
}

/**
 * True once the last card has held its final result for five minutes, no
 * other session is running, and the channel has not been cleared since.
 */
export async function idleDue(sql: Sql): Promise<boolean> {
  const rows = await sql<{ due: boolean }[]>`
    SELECT EXISTS (
             SELECT 1
               FROM bot.discord_session_messages
              WHERE NOT cleared
                AND finalized_at <= NOW() - INTERVAL '5 minutes'
           )
       AND NOT EXISTS (
             SELECT 1
               FROM bot.discord_session_messages
              WHERE finalized_at IS NULL
           ) AS due
  `;
  return rows[0]?.due ?? false;
}

export function insertSessionMessage(
  sql: Sql,
  sessionUid: string,
  channelId: string,
  messageId: string
) {
  return sql`
    INSERT INTO bot.discord_session_messages (session_uid, channel_id, message_id)
    VALUES (${sessionUid}, ${channelId}, ${messageId})
  `;
}

export function finalizeSessionMessage(sql: Sql, sessionUid: string) {
  return sql`
    UPDATE bot.discord_session_messages
       SET finalized_at = NOW()
     WHERE session_uid = ${sessionUid}
  `;
}

/** Every finished card is gone from the channel once it has been cleared. */
export function markFinishedCleared(sql: Sql) {
  return sql`
    UPDATE bot.discord_session_messages
       SET cleared = TRUE
     WHERE finalized_at IS NOT NULL
       AND NOT cleared
  `;
}
