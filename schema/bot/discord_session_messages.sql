CREATE SCHEMA IF NOT EXISTS bot;

-- One row per session card the bot has posted in the session channel.
-- finalized_at is set once the card holds the final result; cleared once the
-- channel has been wiped after it, so the five-minute idle reset runs once.
CREATE TABLE IF NOT EXISTS bot.discord_session_messages (
    session_uid  VARCHAR(20) PRIMARY KEY REFERENCES telemetry.sessions(session_uid) ON DELETE CASCADE,
    channel_id   VARCHAR(50) NOT NULL,
    message_id   VARCHAR(50) NOT NULL,
    finalized_at TIMESTAMPTZ,
    cleared      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Backs the scheduled handler's per-tick sweep for unfinalized cards.
CREATE INDEX IF NOT EXISTS idx_discord_session_messages_pending
ON bot.discord_session_messages(session_uid)
WHERE finalized_at IS NULL;
