CREATE SCHEMA IF NOT EXISTS press;

-- Race-weekend articles, written by the press Worker (press/) and served by web
-- on /news. One article per weekend: a re-run replaces the row.
--
-- body is plain text: paragraphs separated by a blank line, "## " starting a
-- subheading. web escapes it, so nothing stored here is ever rendered as HTML.
-- results / standings are small JSON snapshots for the tables on the page, so
-- an article keeps showing what it described even if telemetry is pruned.
--
-- status: draft (written, not announced), published (visible on /news and
-- posted to Discord), needs_review (the number check still failed after the
-- revisions; `problems` says what).
CREATE TABLE IF NOT EXISTS press.articles (
    id SERIAL PRIMARY KEY,
    weekend_link VARCHAR(255) NOT NULL UNIQUE,
    slug VARCHAR(120) NOT NULL UNIQUE,
    season_link VARCHAR(255),
    track VARCHAR(120) NOT NULL,
    headline VARCHAR(200) NOT NULL,
    standfirst TEXT NOT NULL,
    body TEXT NOT NULL,
    results JSONB NOT NULL DEFAULT '[]',
    standings JSONB NOT NULL DEFAULT '[]',
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    model VARCHAR(100),
    problems JSONB,
    discord_message_id VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ,
    CONSTRAINT ck_articles_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT ck_articles_status CHECK (status IN ('draft', 'published', 'needs_review'))
);

-- The news index reads published articles newest first.
CREATE INDEX IF NOT EXISTS idx_articles_published
ON press.articles(published_at DESC) WHERE status = 'published';
