import { Hono } from "hono";
import { checkSchema, connect, schemaMarkerColumns } from "@f1/db";
import type { LiveResponse, MeResponse, PositionsResponse } from "../shared/api";
import { meState, neighboursOf } from "../shared/board";
import { readViewer } from "./access";
import { loadBoard, pickSession, pickTimeline, pickTrack } from "./api";
import { renderDashboard } from "./dashboard";
import { authApp } from "./auth";
import { botApp, hourlyTick, tick } from "./bot";
import { renderNewsIndex, renderArticle, renderNotFound } from "./newsPages";
import { renderPersonalView } from "./personalView";
import { articleBySlug, articleResults, publishedArticles } from "./queries/news";
import { sessionClassification } from "./queries/classification";
import { roster } from "./queries/entries";
import { buildFeed, fastestLapEvents, penaltyEvents, raceControlEvents, retirementEvents } from "./queries/feed";
import { availableTyreSets, personalDamage } from "./queries/personal";
import { livePositions } from "./queries/positions";
import { latestSession } from "./queries/sessions";
import { currentSession } from "./sessionState";
import { resolveViewerDriver } from "./viewer";

const app = new Hono<{ Bindings: Env }>();

app.get("/", (c) => c.html(renderDashboard()));

app.get("/me", (c) => c.html(renderPersonalView()));

app.get("/news", async (c) => {
  const sql = connect(c.env);
  try {
    return c.html(renderNewsIndex(await publishedArticles(sql)));
  } catch (e) {
    console.error(e);
    return c.text("News is unavailable right now.", 503);
  } finally {
    c.executionCtx.waitUntil(sql.end());
  }
});

app.get("/news/:slug", async (c) => {
  const sql = connect(c.env);
  try {
    const article = await articleBySlug(sql, c.req.param("slug"));
    if (!article) return c.html(renderNotFound(), 404);
    return c.html(renderArticle(article, await articleResults(sql, article.session_uid)));
  } catch (e) {
    console.error(e);
    return c.text("News is unavailable right now.", 503);
  } finally {
    c.executionCtx.waitUntil(sql.end());
  }
});

app.get("/api/live", async (c) => {
  const sql = connect(c.env);
  try {
    const current = await currentSession(sql);
    if (!current) return c.json<LiveResponse>({ state: "none" });
    const { session, timeline, state } = current;

    const viewer = await readViewer(c.env, c.req.raw);

    const [data, raceControl, penalties, retirements, fastestLaps, you] = await Promise.all([
      loadBoard(sql, session),
      raceControlEvents(sql, session.session_uid),
      penaltyEvents(sql, session.session_uid),
      retirementEvents(sql, session.session_uid),
      fastestLapEvents(sql, session.session_uid),
      viewer ? resolveViewerDriver(sql, c.env.BOT_STATE, session.session_uid, viewer) : null,
    ]);

    const classification = state === "ended" ? await sessionClassification(sql, session, data.board) : null;

    return c.json<LiveResponse>({
      state,
      session: pickSession(session),
      track: pickTrack(data.track),
      timeline: pickTimeline(timeline),
      kind: data.kind,
      cutoff: data.cutoff,
      board: data.board,
      currentLap: data.currentLap,
      feed: buildFeed(raceControl, penalties, retirements, fastestLaps),
      you,
      classification,
    });
  } catch (e) {
    console.error(e);
    return c.json<LiveResponse>({ state: "none", error: e instanceof Error ? e.message : String(e) }, 503);
  } finally {
    c.executionCtx.waitUntil(sql.end());
  }
});

app.get("/api/positions", async (c) => {
  const sql = connect(c.env);
  try {
    const current = await currentSession(sql);
    if (!current) return c.json<PositionsResponse>({ live: false });

    const positions = await livePositions(sql, current.session);
    return c.json<PositionsResponse>({ live: true, sessionUid: current.session.session_uid, positions });
  } catch (e) {
    console.error(e);
    return c.json({ live: false, error: e instanceof Error ? e.message : String(e) }, 503);
  } finally {
    c.executionCtx.waitUntil(sql.end());
  }
});

app.get("/api/me", async (c) => {
  const viewer = await readViewer(c.env, c.req.raw);
  if (!viewer) return c.json<MeResponse>({ state: "none" });

  const sql = connect(c.env);
  try {
    const current = await currentSession(sql);
    if (!current) return c.json<MeResponse>({ state: "none" });
    const { session, timeline, state } = current;

    const resolved = await resolveViewerDriver(sql, c.env.BOT_STATE, session.session_uid, viewer);
    if (!resolved) return c.json<MeResponse>({ state, resolved: false });

    const [data, sessionRoster] = await Promise.all([loadBoard(sql, session), roster(sql, session.session_uid)]);
    const me = data.board.find((r) => r.user_id === resolved.userId);
    const base = { state, resolved: true, driverName: resolved.driverName, session: pickSession(session) };
    if (!me && data.kind === "qualifying") {
      // The board hides eliminated drivers, so a missing row in qualifying means out of this segment.
      const out = data.previous?.results.find((r) => r.user_id === resolved.userId);
      return c.json<MeResponse>({
        ...base,
        kind: data.kind,
        meState: "eliminated",
        eliminated: data.previous
          ? { segment: data.previous.segment, position: out?.position ?? null, best_lap_time_ms: out?.best_lap_time_ms ?? null }
          : null,
      });
    }
    if (!me) return c.json<MeResponse>({ ...base, kind: data.kind, meState: "waiting" });

    const stage = meState(me, state === "ended");
    const telemetryPublic = sessionRoster.find((r) => r.user_id === resolved.userId)?.telemetry_public ?? false;
    const showCar = telemetryPublic && (stage === "racing" || stage === "pit");
    const { ahead, behind } = stage === "racing" || stage === "pit" ? neighboursOf(data.board, me.user_id) : { ahead: null, behind: null };

    const [tyreSets, damage, classification] = await Promise.all([
      showCar ? availableTyreSets(sql, session.session_uid, me.user_id) : [],
      showCar ? personalDamage(sql, session.session_uid, session.session_start_utc, me.user_id) : null,
      stage === "ended" || stage === "retired" || stage === "finished"
        ? sessionClassification(sql, session, data.board)
        : null,
    ]);

    return c.json<MeResponse>({
      ...base,
      timeline: pickTimeline(timeline),
      kind: data.kind,
      me,
      meState: stage,
      ahead,
      behind,
      totalLaps: timeline?.total_laps || session.total_laps || null,
      currentLap: data.currentLap,
      telemetryPublic,
      tyreSets,
      damage,
      result: classification?.rows.find((r) => r.user_id === me.user_id) ?? null,
      resultSource: classification?.source ?? null,
    });
  } catch (e) {
    console.error(e);
    return c.json<MeResponse>({ state: "none", error: e instanceof Error ? e.message : String(e) }, 503);
  } finally {
    c.executionCtx.waitUntil(sql.end());
  }
});

app.get("/api/health", async (c) => {
  const sql = connect(c.env);
  try {
    const schema = await checkSchema(() => schemaMarkerColumns(sql));
    const session = schema.ok ? await latestSession(sql) : null;

    return c.json(
      {
        ok: schema.ok,
        missing: schema.missing,
        latencyMs: schema.latencyMs,
        latestSession: session?.session_uid ?? null,
      },
      schema.ok ? 200 : 503
    );
  } catch (e) {
    console.error(e);
    return c.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 503);
  } finally {
    c.executionCtx.waitUntil(sql.end());
  }
});

app.route("/", botApp);
app.route("/", authApp);

/** Matches the second entry in `wrangler.jsonc`'s `triggers.crons`; the other entry is the per-minute tick. */
const HOURLY_CRON = "0 * * * *";

export default {
  fetch: app.fetch,
  scheduled(event, env, ctx) {
    ctx.waitUntil(event.cron === HOURLY_CRON ? hourlyTick(env) : tick(env));
  },
} satisfies ExportedHandler<Env>;
