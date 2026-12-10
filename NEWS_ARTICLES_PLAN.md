# Race news articles plan — written 2026-12-09

After every league race, a news Worker writes a race report with Workers AI and
saves it to Postgres. The web app shows it under `/news`, and the bot posts a
link in Discord. Every decision below is already made. The work is split
between two agents who can run **in parallel**:

- **Agent A: plumbing.** The table, the `news/` Worker skeleton (trigger,
  Workflow, save), the web `/news` pages and the bot announcement. A also
  writes a stub generator, so the whole pipeline runs end to end on day one.
- **Agent B: the writer.** Everything inside `news/src/generate/`: the data
  dossier, story ranking, prompts, model calls, the fact checker and the
  writing research.

They share one contract (§3). A never edits `news/src/generate/`, and B edits
nothing outside it.

Reference material: branch `draft/race-articles-worker` (discarded attempt).
Reuse **only** what §6.6 names. Don't copy its structure: its listener→Queue
trigger, `league.yaml`, invented points tables and seasons are all left out
here on purpose.

---

## 1. Architecture

```
listener (unchanged) ──writes──▶ Postgres ◀── Hyperdrive ──┐
                                                           │
news Worker  ── cron * * * * * ── finds a finished race with no article
             └─ creates Workflow instance "race-article"
                 1. generate  (B: dossier → plan → write → check → [revise])
                 2. save      (A: UPDATE news.articles SET status='published')
                                                           │
web  /news, /news/:slug ── reads news.articles ────────────┤
bot  cron tick, step "announceArticles" ── posts link ─────┘
```

### Why the trigger is a cron poll, not a listener webhook

Options considered:

1. **The listener POSTs a webhook / Queue message** (the draft did this). This
   needs a Cloudflare credential in `.env` and a public, authenticated endpoint.
   It also fires at the wrong moment: the listener can't tell when results are
   *final*. The game's classification arrives about 30 s after `SEND`, a derived
   one 60 s after it, and a late game classification can replace the derived one.
   If the Worker is down when the webhook fires, the race gets no article.
2. **The bot's cron triggers it.** No listener change, but it couples the bot to
   article generation.
3. **The news Worker polls the database each minute (chosen).** No listener
   change and no credentials. It self-heals: a missed tick is picked up by the
   next one. It costs one cheap indexed query a minute, and Hyperdrive caching
   is already off project-wide, so the poll sees fresh rows. It adds at most
   about a minute of latency to a pipeline that takes a minute or more anyway.

The bot announces by sweeping for unannounced published articles on its
existing per-minute tick. No service binding is needed in either direction, so
there is no deploy-order or circular-binding problem. The link is posted within
about 60 s of the save. The article is already on the web when the link
arrives, because the web needs no "publish" step.

### Cloudflare pieces

| Piece | Use |
|---|---|
| Workers Cron Trigger | the minute poll (§4.2) |
| **Workflows** | durable steps with per-step retries. Each LLM call is its own step, so a failed call retries alone and the earlier calls aren't paid for twice. Instance logs show every step's input and output. |
| Workers AI binding (`AI`) | the model calls |
| **AI Gateway** | logs every prompt and response (essential for tuning article quality), shows cost, can set a spend cap, and lets the writer be pointed at another provider later |
| Hyperdrive (existing id) | reads telemetry, writes `news.articles` |

Not used: Queues (nothing to buffer), Durable Objects/Agents SDK (no
conversation state), D1/R2 (the article belongs next to the session it
describes, in Postgres), Vectorize (no retrieval need).

---

## 2. Database — `schema/news/articles.sql` (Agent A)

A new `news` schema, the same pattern as `bot`. Add `"news": ["articles.sql"]` to
`SCHEMA_EXECUTION_ORDER` in `schema/run_schema.py` after `bot`. `CREATE ... IF
NOT EXISTS` applies cleanly on the listener's next start, so no database
recreate is needed. The listener image is rebuilt because `schema/` changed.

```sql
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
```

- `slug`: `YYYY-MM-DD-<tracks.name lowercased, non-alnum → '-'>`, using the
  race's `session_start_utc` date in UTC. On a collision append `-2`, `-3`, and
  so on.
- `body_md` uses a **restricted markdown subset**: paragraphs separated by a
  blank line, `## ` subheadings, `**bold**`, `*italic*`. No links, images,
  tables or HTML. The web renders only this subset (§5.1).
- `usage` holds `{ calls, inputTokens, outputTokens }` summed over the run, so
  cost per article can be watched over time.
- Add `ArticleRow` to `packages/db/src/schema.ts`. Do **not** add the table to
  the schema health probe; `web` and `bot` must stay healthy if the news Worker
  never ships.

---

## 3. The contract between A and B

A creates `news/src/contract.ts` exactly like this. B's code imports from it.

```ts
import type { WorkflowStep } from "cloudflare:workers";
import type { Sql } from "@f1/db";
import type { NewsEnv } from "./env";

export interface GenerateInput {
  env: NewsEnv;
  /** B may wrap each LLM call in its own step.do so it retries on its own. */
  step: WorkflowStep;
  /** Opens a fresh Hyperdrive connection; the caller of each step closes it. */
  connect: () => Sql;
  sessionUid: string;
}

export interface GeneratedArticle {
  headline: string;        // ≤ 90 chars, no trailing full stop
  standfirst: string;      // one sentence, ≤ 35 words
  bodyMarkdown: string;    // the §2 markdown subset, citations already stripped
  driversMentioned: number[]; // identity.users ids named in the article
  model: string;
  usage: { calls: number; inputTokens: number; outputTokens: number };
}

/** Throws if no publishable article could be produced; the Workflow marks the row failed. */
export type Generate = (input: GenerateInput) => Promise<GeneratedArticle>;
```

The entry point is `news/src/generate/index.ts`, `export const generate:
Generate`. A ships a **stub** there that queries `race_classification` and
returns a plain article ("X won at Y from Z on the grid…" plus one paragraph
listing the finishing order), with `model: "stub"`. B replaces that file's
body and adds files beside it. Return values crossing `step.do` must be
JSON-serialisable.

`NewsEnv` (Agent A, `news/src/env.ts`): `HYPERDRIVE`, `AI`, `RACE_ARTICLE`
(Workflow binding), and vars `AI_GATEWAY_ID`, `PLANNER_MODEL`, `WRITER_MODEL`.
B owns the values of the model vars.

---

## 4. Agent A — plumbing

Execute top to bottom without stopping to test between tasks. Verify once at
the end (§4.6).

### 4.1 `news/` Worker package

Add `news` to the root `package.json` workspaces. Copy `bot/`'s layout:
`package.json` (dev/test/typecheck/deploy scripts), `tsconfig.json`,
`vitest.config.ts`, `src/`.

`news/wrangler.jsonc`:

- `name: "formula1-news"`, `nodejs_compat`, `workers_dev: false`,
  `preview_urls: false`, **no routes**. It has no public surface.
- `triggers.crons: ["* * * * *"]`
- `workflows: [{ name: "race-article", binding: "RACE_ARTICLE", class_name: "RaceArticle" }]`
- `ai: { binding: "AI" }`
- `hyperdrive`: same block as `bot/wrangler.jsonc` (same id and local string)
- `vars`: `AI_GATEWAY_ID: "f1-news"`, `PLANNER_MODEL` and `WRITER_MODEL` (B sets
  their values; A starts both at `"@cf/openai/gpt-oss-120b"`)
- `observability` as in `bot`

### 4.2 Trigger (`news/src/index.ts` `scheduled`)

A query in `news/src/queries.ts` finds races that are ready:

```sql
SELECT s.session_uid
FROM telemetry.sessions s
JOIN telemetry.events_race_control e
  ON e.session_uid = s.session_uid AND e.event_code = 'SEND'
WHERE s.session_type IN ('RACE', 'RACE_2', 'RACE_3')      -- main races; SPRINT_RACE folds into the weekend's report
  AND s.network_game IS TRUE                               -- league lobbies, not offline testing
  AND e.created_at < NOW() - INTERVAL '3 minutes'          -- let the game/derived classification settle
  AND e.created_at > NOW() - INTERVAL '24 hours'           -- never backfill history by surprise
  AND EXISTS (SELECT 1 FROM telemetry.race_classification rc WHERE rc.session_uid = s.session_uid)
  AND NOT EXISTS (SELECT 1 FROM news.articles a WHERE a.session_uid = s.session_uid)
  AND s.session_start_utc > NOW() - INTERVAL '2 days'      -- lets the planner use idx_sessions_start_utc
```

Check `network_game` against the stored 2026-12-06 race and the event code
string against `listener/enums/event_codes.py`. Drop a condition only if it is
wrong for real data.

For each row: `INSERT INTO news.articles (session_uid, slug) ... ON CONFLICT
(session_uid) DO NOTHING RETURNING id`. Only if a row came back, call
`env.RACE_ARTICLE.create({ id: \`article-${id}\`, params: { sessionUid } })`.
If `create` throws, set `status='failed', error=<message>`. The insert is the
dedupe: overlapping ticks can't start two runs.

### 4.3 Workflow (`news/src/workflow.ts`)

```ts
export class RaceArticle extends WorkflowEntrypoint<NewsEnv, { sessionUid: string }> {
  async run(event, step) {
    const { sessionUid } = event.payload;
    try {
      const article = await generate({ env: this.env, step, connect: () => connect(this.env), sessionUid });
      await step.do("save", RETRY, () => saveArticle(...));   // upsert by session_uid, status='published', published_at=NOW()
    } catch (e) {
      await step.do("mark failed", RETRY, () => markFailed(sessionUid, message(e)));
      throw e;
    }
  }
}
```

- `saveArticle` **upserts** by `session_uid`. Inserting when no row exists (and
  computing the slug) is what makes a manual rerun work:
  `npx wrangler workflows trigger race-article '{"sessionUid":"…"}'`. A rerun
  over an already-published article overwrites it and leaves `announced_at`
  alone, so it is not reposted.
- `RETRY = { retries: { limit: 3, delay: "10 seconds", backoff: "exponential" } }`.
- Close every `connect()` in a `finally`, as the bot does.

### 4.4 Web (`web/`)

- `web/worker/queries/news.ts`: `publishedArticles(sql, limit = 30)` (list
  fields only, no body) and `articleBySlug(sql, slug)` (published only).
- `GET /news`: server-rendered HTML list showing headline, standfirst, track
  and date, newest first.
- `GET /news/:slug`: headline, standfirst, track/date line, rendered body, then
  the **race result table rendered from `race_classification`**. Reuse
  `sessionClassification`/`raceClassification` from
  `web/worker/queries/classification.ts`. The table never comes from the LLM:
  that saves tokens and can't be wrong. Return 404 for unknown or unpublished
  slugs.
- Render server-side with Hono's `html` helper, with no client bundle.
  Articles are static, so `web/build.mjs` is untouched. Add a small
  `news.css` section to `web/client/styles.css` (readable measure around 68ch,
  the existing dark palette). Make it look like a news page, not the timing
  board.
- `web/worker/markdown.ts`: about 25 lines. Escape HTML first, then split on
  blank lines and map `## ` → `<h2>`, else `<p>`, with `**…**`/`*…*` inline.
  Nothing else is interpreted.
- One "News" link in the dashboard header. Nothing else in the existing UI
  changes.

### 4.5 Bot (`bot/`)

- `bot/wrangler.jsonc` vars: `DISCORD_NEWS_CHANNEL_ID: ""` (the user fills it
  in) and `SITE_URL: "https://f1.crunchypancake.com"`.
- `bot/src/queries/news.ts`: `unannouncedArticles(sql)` selects `status =
  'published' AND announced_at IS NULL AND published_at > NOW() - INTERVAL '1
  day'`. `markAnnounced(sql, id, messageId)`.
- New `step("announceArticles", …)` in `tick()`, after `finalizeCards`, a no-op
  when the channel id is empty. Post **an embed, not a bare link**. The site is
  behind Access, so Discord's unfurl would show the login page. Embed: `title`
  = headline, `url` = `${SITE_URL}/news/${slug}`, `description` = standfirst,
  `footer` = track display name and date, colour = the app accent. No
  @mentions.
- Mark the article announced only after Discord returns 2xx. A failed post
  retries on the next tick.

### 4.6 Docs and final verification

- `CLAUDE.md`: add the `news` row to the component table and one short
  `### News` paragraph under Architecture covering the poll, Workflow, table and
  bot sweep. Describe the current behaviour only.
- `DEPLOYMENT.md`: the Workers Builds connection for `news/` (root directory
  `news`), creating the AI Gateway `f1-news` (logging on, caching off), and
  setting `DISCORD_NEWS_CHANNEL_ID`.
- At the end, once: `npm run typecheck --workspaces` and `npm test
  --workspaces`. Run `news` with `wrangler dev --test-scheduled` against the
  local stack and the 2026-12-06 race, temporarily widening the 24 h window
  locally (don't commit that). Check that the stub article appears on `/news`.
  Tests: only the markdown renderer (pure, about 5 cases). Nothing else for now.

---

## 5. Agent B — the writer (`news/src/generate/`)

### 5.1 Principle: code finds the story, the model tells it

What fails with LLM sports writing on raw data: the model drowns in numbers,
picks the wrong story, invents causes ("struggling with tyre wear"), and gets
positions and gaps wrong. Tool-calling agents that browse the database make
this worse and cost more, because every tool round re-sends the whole context.
So:

1. **Code** builds a compact, fact-numbered **dossier** and **ranks
   storylines**. The "MCP-like tools" are typed TS query functions that the
   pipeline calls deterministically. No model writes SQL or chooses queries.
2. **LLM call 1 (planner)** picks the angle and outline from the ranked
   storylines (JSON mode).
3. **LLM call 2 (writer)** writes prose from the outline, given only the facts
   the outline cites.
4. **Code** checks the draft. **LLM call 3 (revise)** runs only if the check
   fails, at most once.

That is 2 calls normally and 3 at most, each a `step.do`.

### 5.2 Step "dossier" (code only)

Files: `generate/data/*.ts` (queries) and `generate/dossier.ts`. Every query is
a named function taking `(sql, sessionUid)` and returning typed rows. Stay off
`car_frame` and the other hypertables. Everything below comes from small
tables. If something truly needs `car_frame`, bound `timestamp` from
`session_start_utc` (CLAUDE.md).

| Section | Source | Contents |
|---|---|---|
| `meta` | sessions, tracks, session_timeline (first/last row only), events_race_control | track, date, laps, starters/finishers, weather at start and end and whether it rained, SC/VSC/red flag periods with laps, classification `source` (game/derived) |
| `quali` | same `weekend_link`, qualifying session types, `qualifying_classification` | pole and gap to P2/P3. If the race used one-shot or short quali, that one. Biggest gap between quali and race result. |
| `sprint` | same weekend `SPRINT_RACE` session | winner, podium, top movers (one or two lines) |
| `result` | race_classification + entries + teams | per driver: pos, grid, ±places, status/reason, gap or laps down (only when `total_race_time` is present), best lap, stops, compound sequence with stop laps, penalty seconds, game points if not NULL |
| `laps` | lap_positions, laps | leader per lap range, lead changes, lap-1 movers (grid → end of lap 1), gap at the line each lap from cumulative `lap_time_ms` (top 6 only) |
| `battles` | cumulative lap times | pairs within 1.0 s for ≥ 3 consecutive laps: laps, closest gap, who came out ahead, whether they swapped |
| `incidents` | events_collisions, events_penalties (not WARNING), events_retirements, events_overtakes | who hit whom, on which lap; penalties with infringement and lap; DNFs with lap and reason; overtakes per driver; passes for a podium place in the last 5 laps |
| `fastest` | events_fastest_laps / laps | fastest lap, driver, lap number |
| `teammates` | entries.team_id | for each pair: quali and race head-to-head |
| `history` | race_classification over previous `network_game` races (same `user_id`s) | per driver: races, wins, podiums, best finish, last 3 results. Derived milestones: first race, first win, first podium, first points, career-best finish, win/podium streaks, best result at this track |
| `season` | only if `season_link` is non-null **and** ≥ 2 races share it **and** `game_points` is non-null | standings before and after, change in places, gap to leader. Otherwise omit the section entirely; never invent a points system. |

Rules:

- **Fact ids** are short and stable, for example `r.kasper` (result line),
  `b.2` (battle), `i.pen.3`, `h.mads.firstwin`. Every fact is one line of
  plain text, not JSON. That is about 3× cheaper in tokens and easier for the
  model to quote. Example:
  `[r.mads] Mads_GT P1 from P1 grid · 29 laps · winner · best 1:30.512 · 1 stop M→H lap 13 · 25 pts`
- **Format numbers once, in code**: lap times `1:30.512`, gaps `+9.378s`,
  positions `P5`. The model copies them as written and never does arithmetic.
  Precompute every derived number it might want, such as places gained,
  margins and points deltas.
- **Missing is not zero.** A NULL gap or time is left out of the line, not
  printed as `0`. A derived classification (`source='derived'`) has no gaps and
  no game points. Put that in `meta` so the writer doesn't call it final.
- Anonymous `Player N` drivers are marked `(anonymous)` and get a single mention.
- **Size budget**: aim for a dossier under 3,500 tokens for a 20-car field.
  Never include per-lap rows per driver; that is what blows up token counts.
  Log the dossier's character count.

### 5.3 Story ranking (code, `generate/stories.ts`)

Score candidates from the dossier with a plain weighted table that is easy to
tune. Each candidate has `{ id, kind, score, headline_hint, factIds,
drivers }`. Suggested kinds, highest first: first-ever win or podium,
championship lead change, winner and how they won (always present), last-lap or
<1 s finish, comeback (≥ 5 places gained), front-runner disaster (grid top 5 →
DNF or ≥ 5 places lost), a collision between two drivers, a penalty that
changed a position, lead changes, a long battle, teammate battle, a streak
extended or ended, strategy outlier (stops differ from the field's mode),
fastest lap. Pass the top 8 to the planner.

### 5.4 Step "plan" (LLM 1, `PLANNER_MODEL`, JSON mode via `response_format`)

Input: a short editor brief plus the full dossier plus the ranked stories.
Output schema:

```json
{ "angle": "…", "headline": "…", "standfirst": "…",
  "sections": [ { "heading": "…|null", "purpose": "…", "factIds": ["…"] } ] }
```

The brief tells it to lead with the strongest story (not always the winner),
to plan 4–6 body sections plus a final **"around the field" roundup that names
every classified driver not covered elsewhere**, and to use only fact ids that
exist. Validate in code: unknown fact ids are dropped, and a missing roundup is
appended. Use low reasoning effort and `max_tokens` about 1,000.

### 5.5 Step "write" (LLM 2, `WRITER_MODEL`)

Input: the style guide (§5.7), the plan, **only the facts the plan cites**
plus the one-line roster (names, teams, numbers), and one short exemplar
article (§5.7). Output: `HEADLINE:` / `STANDFIRST:` / `---` / the body, with
`[[fact-id]]` citations at the end of sentences. This is the draft's format
and parser, reused. `max_tokens` about 2,000 and 450–750 words.

### 5.6 Step "check" (code) and "revise" (LLM 3, at most once)

Reuse and extend the draft's `checker.ts`:

1. **Numbers**: every number in a paragraph appears in a fact that paragraph
   cites (the draft's rule). Also map ordinal and cardinal words ("fifth",
   "twelve") to digits so "finished fifth" can't slip past when the fact says
   P6. Headline and standfirst numbers must exist somewhere in the dossier.
2. **Names**: every roster name is matched case-insensitively. Each classified
   driver appears at least once (the roundup guarantee).
3. **Shape**: 450–750 words, ≤ 4 subheadings, no tables, lists, links or
   emoji, the format parsed.
4. **Banned phrasing** (a list B keeps in `style.ts`): the words "data",
   "telemetry", "fact"; stock AI and sportswriting clichés ("testament to",
   "showcased", "nail-biting", "masterclass", "delivered a … performance",
   "in a thrilling", "when the dust settled", "it remains to be seen"); any
   invented-cause vocabulary that names a mechanism the facts don't support
   ("tyre wear", "struggled with grip", "frustrated").

If there are problems, run one revision with the problem list. After it, drop
any **non-lead** paragraph still failing the number check. If the lead
paragraph fails, or the article falls under 350 words, throw. The Workflow
marks the row failed and nothing is published. Name and shape problems after
the revision are logged, not fatal. Strip citations and fill
`driversMentioned` from roster matches.

### 5.7 Writing research and the style guide (`generate/style.ts`)

B's research task: read 5–8 real race reports (for example from Autosport, The
Race, BBC Sport and Motorsport.com) and distil **what makes them readable**
into rules, not imitation. Start from the draft's `STYLE_GUIDE` in
`press/src/prompt.ts` and `docs/article-research/baseline-miami-article.md`.
The baseline is a good quality bar for tone and specificity, but too long and
too table-heavy. Rules the guide must contain:

- **Audience**: league members reading about themselves and their friends.
  Every classified driver is named at least once. Credit good drives specifically
  (what they did, with the number), not generically. Bad days are reported
  plainly and with dry wit, never mockery. No one is "the loser".
- **Structure**: headline with the story, not "X wins Y GP". A standfirst. The
  lead paragraph answers who won, how, and the biggest other story. Then the
  sections in planned order, then the roundup. End on what comes next (the
  championship) only when `season` exists.
- **Voice**: a British F1 correspondent. Short declarative sentences, concrete
  verbs ("passed", "pitted", "held off"), one idea per sentence, past tense,
  surnames-style short names after the first mention (the gamertag first, then
  a short form only if the roster makes it unambiguous). No quotes, since there
  are none.
- **Truth**: never state a cause, feeling, strategy intent or corner that
  isn't a fact. Describe what happened and leave out why.
- **Exemplar**: B writes one 350-word exemplar from a fictional race with
  fictional names, labelled as an example of style only, never of content.
  It costs about 500 tokens per call and lifts quality more than any rule.
  Keep it in the system prompt, not the user turn.

### 5.8 Model choice and cost

Don't pin a model in code: `PLANNER_MODEL` and `WRITER_MODEL` are vars.
Starting point, which B confirms against the live catalog first:

- `@cf/openai/gpt-oss-120b`: $0.35/M in, $0.75/M out, 128k context, no
  deprecation date listed. The default for both.
- `@cf/zai-org/glm-5.2`: the flagship to try as `WRITER_MODEL`. Check its
  price on the model page.
- **Don't use `@cf/moonshotai/kimi-k2.6`** (the draft's model). Its planned
  deprecation date was 2026-11-20.

Budget per article: about 5k in/1k out (plan), 3k in/1.5k out (write), and at
most 5k in/1.5k out (revise). That is under 15k input and under 5k output
tokens, plus reasoning tokens. On gpt-oss-120b that is **under $0.01 per
article**. Even a frontier third-party model routed through AI Gateway stays
around $0.10. The levers that keep it there: the dossier budget (§5.2), facts
filtered per call (§5.5), one revision at most, and no tool-calling loops.

B evaluates by running the pipeline against every stored league race (at least
the 2026-12-06 Yas Marina race) with both candidate models and reading the
output. Do this with a dev-only route on the news Worker (`GET
/preview/:sessionUid` returns the dossier, plan, draft, check problems and
usage as JSON, without saving). The Worker has no route in production, so this
is only reachable under `wrangler dev`. The AI binding runs remotely in
`wrangler dev`, so it needs Cloudflare auth.

Tests: only `checker.ts` (pure functions, the guardrail). The draft's
`press/test/checker.test.ts` is a starting point.

---

## 6. Decisions

1. Trigger: a news-Worker cron poll on the database. **No listener changes.**
2. One article per **main race** session. Quali and a same-weekend sprint are
   sections of it, not separate articles.
3. Postgres `news.articles`, one row per race, read directly by web and bot.
   There is no publish step.
4. The bot announces by sweep on its minute tick, as an embed, with no @mentions.
5. The results table on the article page comes from the database, not the LLM.
6. Reused from `draft/race-articles-worker`: the citation format and
   `checker.ts`/`parseDraft`, the `STYLE_GUIDE` text as a starting point, the
   baseline article and briefings in `docs/article-research/` as research input,
   and the storyline-ranking idea from the briefings. Not reused: the Queue
   trigger, `league.yaml`/`league.ts` (invented points and seasons), Discord
   posting from the press Worker, and `weekend.ts`/`facts.ts` structure.
7. No championship section unless the game's own `season_link` and
   `game_points` support it.
8. Failed articles stay `failed` and invisible. Rerun manually with `wrangler
   workflows trigger` (§4.3).

## Out of scope (later)

- A "Read the race report →" button on the ended dashboard and on `/me`
  (`drivers_mentioned` already supports "you're in this one").
- Qualifying-only or practice articles, and season reviews.
- Mapping gamertags to Discord nicknames in prose.
- Regression tests that lock article quality down. The user will add these
  once the output is good.

## Possible improvement: driver profiles (not started)

Add a profile step to `generate`: one profile per driver, built in code from the stored data, before
anything is written. Each profile holds:

- the race's key events for that driver: collisions (with whom, which lap, severity), overtakes made and
  suffered, penalties and their cause, retirement;
- grid and finishing position, positions after lap 1 and the lowest and highest held;
- pit stops, stint lengths and tyre sets used;
- history from earlier races (results, wins, podiums, streaks) and the championship standings, once the
  app tracks standings.

The profiles are the writer's input. Whether they go to a refiner first (which picks the angle and the
facts worth using per driver) and then a writer, or straight to a writer, is to be settled by research:
what has worked for others generating sports match reports from structured data. The existing steps
stay after the writer: number and citation checks, sentence verification, one revision.

`dossier.ts` already builds a per-driver `d.<name>` roll-up of contact, penalties, overtakes and
positions; profiles would extend that into a full, separate step.
