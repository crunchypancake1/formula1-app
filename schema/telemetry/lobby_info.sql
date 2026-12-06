-- Lobby roster (source: Lobby Info packet, Packet 9)
--
-- Lobby packets carry session UID 0, so the listener keeps the latest roster
-- and writes it under the session that starts next.
CREATE TABLE IF NOT EXISTS telemetry.lobby_info (
    session_uid VARCHAR(20) PRIMARY KEY REFERENCES telemetry.sessions(session_uid) ON DELETE CASCADE,
    num_players SMALLINT NOT NULL,
    players JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
