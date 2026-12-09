CREATE SCHEMA IF NOT EXISTS news;

CREATE TABLE IF NOT EXISTS news.articles (
    id                 SERIAL PRIMARY KEY,
    session_uid        VARCHAR(20) NOT NULL UNIQUE REFERENCES telemetry.sessions(session_uid) ON DELETE CASCADE,
    slug               VARCHAR(120) NOT NULL UNIQUE,
    status             VARCHAR(12) NOT NULL DEFAULT 'generating',
    headline           TEXT,
    standfirst         TEXT,
    body_md            TEXT,
    drivers_mentioned  INTEGER[] NOT NULL DEFAULT '{}',
    model              VARCHAR(120),
    usage              JSONB,
    error              TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at       TIMESTAMPTZ,
    announced_at       TIMESTAMPTZ,
    discord_message_id VARCHAR(50),
    CONSTRAINT ck_articles_status CHECK (status IN ('generating', 'published', 'failed')),
    CONSTRAINT ck_articles_published CHECK (status <> 'published' OR (headline IS NOT NULL AND body_md IS NOT NULL))
);

-- /news lists newest first.
CREATE INDEX IF NOT EXISTS idx_articles_published ON news.articles(published_at DESC) WHERE status = 'published';
