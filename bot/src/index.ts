import { Hono } from "hono";
import { checkSchema, connect, schemaMarkerColumns, type SessionRow, type Sql } from "@f1/db";
import { articleEmbed } from "./discord/articleEmbed";
import { clearChannel, DiscordApiError, editMessage, postEmbed, postMessage } from "./discord/client";
import { finalCardFor, idleCard, placeholderCard } from "./discord/cards";
import {
  cleanupLeftoverChannels,
  ensureSessionChannel,
  forgetSessionChannel,
} from "./discord/channelStore";
import { COMMANDS, COMPONENTS, ensureCommands } from "./discord/commands";
import { dispatchEvent, type WebhookEvent } from "./discord/events";
import { dispatchInteraction, type Interaction } from "./discord/interactions";
import { syncMembers } from "./discord/memberStore";
import { ensureTeamRoles } from "./discord/roleStore";
import { verifyRequestHeaders } from "./discord/verify";
import type { BotEnv } from "./env";
import {
  finalizeSessionMessage,
  idleDue,
  insertSessionMessage,
  markFinishedCleared,
  pendingSessionMessages,
  sessionMessage,
} from "./queries/discordState";
import { markAnnounced, unannouncedArticles } from "./queries/news";
import { resultDataFor } from "./queries/results";
import { latestSession, sessionByUid } from "./queries/sessions";
import { latestTimeline } from "./queries/timeline";
import { trackById } from "./queries/tracks";

const app = new Hono<{ Bindings: BotEnv }>();

/** Path-scoped Workers Routes don't strip the prefix, so every path starts with `/bot`. */
app.get("/bot", (c) =>
  c.json({ service: "formula1-bot", status: "ok", health: "/bot/health" })
);

/** Both must 401 an unsigned request — the portal probes that before saving the URL. */
app.post("/bot/interactions", async (c) => {
  const raw = await c.req.text();
  if (!(await verifyRequestHeaders(c.env.DISCORD_PUBLIC_KEY, c.req.raw.headers, raw))) {
    return c.text("invalid request signature", 401);
  }

  const interaction = JSON.parse(raw) as Interaction;
  const response = await dispatchInteraction(
    interaction,
    c.env,
    (promise) => c.executionCtx.waitUntil(promise),
    { commands: COMMANDS, components: COMPONENTS }
  );
  return c.json(response);
});

app.post("/bot/events", async (c) => {
  const raw = await c.req.text();
  if (!(await verifyRequestHeaders(c.env.DISCORD_PUBLIC_KEY, c.req.raw.headers, raw))) {
    return c.text("invalid request signature", 401);
  }

  // 204 for the PING and every real event alike; a JSON body makes Discord retry.
  c.executionCtx.waitUntil(dispatchEvent(JSON.parse(raw) as WebhookEvent, c.env));
  return c.body(null, 204);
});

app.get("/bot/health", async (c) => {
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

/**
 * A session's timeline going quiet this long means it has actually ended —
 * matches `web/worker/sessionState.ts`'s LIVE_THRESHOLD_MS, which uses the same
 * "session_timeline is sampled at packet rate" assumption.
 */
const STALE_THRESHOLD_MS = 60_000;

/**
 * Clears the channel and posts the session's placeholder card the first time
 * a live session is seen. Non-race sessions get a Discord-native countdown
 * seeded from `session_time_left` at post time; races never do, since they
 * are not time-bounded the same way.
 */
async function ensurePlaceholderCard(
  sql: Sql,
  token: string,
  session: SessionRow,
  channelId: string
): Promise<void> {
  if (await sessionMessage(sql, session.session_uid)) return;
  if (await isSessionDone(sql, session)) return;

  const track = await trackById(sql, session.track_id);
  const isRace = session.session_type.includes("RACE");
  const timeline = isRace ? null : await latestTimeline(sql, session.session_uid);
  const countdownUnix = timeline
    ? Math.round(Date.now() / 1000 + timeline.session_time_left)
    : null;

  await clearChannel(token, channelId);
  await markFinishedCleared(sql);
  const message = await postMessage(token, channelId, placeholderCard(session, track, countdownUnix));
  await insertSessionMessage(sql, session.session_uid, channelId, message.id);
}

/** A session is done once a newer one exists, or its timeline stalls. */
async function isSessionDone(sql: Sql, session: SessionRow): Promise<boolean> {
  const latest = await latestSession(sql);
  if (latest && latest.session_uid !== session.session_uid) return true;

  const timeline = await latestTimeline(sql, session.session_uid);
  if (!timeline) return false;
  return Date.now() - timeline.timestamp.getTime() > STALE_THRESHOLD_MS;
}

/** Finalizes every tracked-but-unfinalized card whose session has actually ended. */
async function finalizePendingCards(sql: Sql, token: string): Promise<void> {
  const pending = await pendingSessionMessages(sql);
  for (const row of pending) {
    const session = await sessionByUid(sql, row.session_uid);
    if (!session || !(await isSessionDone(sql, session))) continue;

    const track = await trackById(sql, session.track_id);
    const data = await resultDataFor(sql, session);
    const content = finalCardFor(session, track, data);
    try {
      await editMessage(token, row.channel_id, row.message_id, content);
    } catch (e) {
      // The card was cleared or its channel deleted; there is nothing left to edit.
      if (!(e instanceof DiscordApiError && e.status === 404)) throw e;
    }
    await finalizeSessionMessage(sql, session.session_uid);
  }
}

/** Posts each published, unannounced article; one that fails to post is retried next tick. */
async function announceArticles(sql: Sql, token: string, channelId: string, siteUrl: string): Promise<void> {
  for (const article of await unannouncedArticles(sql)) {
    const message = await postEmbed(token, channelId, articleEmbed(article, siteUrl));
    await markAnnounced(sql, article.id, message.id);
  }
}

/**
 * Runs one independent piece of a tick, logging its failure instead of
 * propagating. The pieces don't depend on each other, and a single try/catch
 * around the whole tick meant the first one to throw silently cancelled the
 * rest — a missing table in the role step took session cards down with it.
 */
async function step(name: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (e) {
    // Workers Logs drops the message line from a logged Error's stack, so name it explicitly.
    const message = e instanceof Error ? e.message : String(e);
    console.error(`tick step "${name}" failed: ${message}`, e);
  }
}

/** Read once per tick and shared by both the per-minute and hourly branches below. */
async function readBotToken(env: BotEnv): Promise<string | null> {
  try {
    return await env.DISCORD_BOT_TOKEN.get();
  } catch (e) {
    console.error("tick could not read DISCORD_BOT_TOKEN:", e);
    return null;
  }
}

/**
 * Reconciles team roles against the guild. Roles change only when someone
 * edits the guild by hand, so this runs on its own hourly cron branch rather
 * than every minute — see `ensureTeamRoles` for why no caching is needed
 * in between.
 */
async function hourlyTick(env: BotEnv): Promise<void> {
  const token = await readBotToken(env);
  if (!token) return;

  await step("teamRoles", async () => {
    await ensureTeamRoles(token, env.DISCORD_GUILD_ID);
  });
}

async function tick(env: BotEnv): Promise<void> {
  const token = await readBotToken(env);
  if (!token) return;

  await step("commands", async () => {
    await ensureCommands(env.BOT_STATE, token, env.DISCORD_GUILD_ID);
  });

  await step("members", async () => {
    await syncMembers(env.BOT_STATE, token, env.DISCORD_GUILD_ID);
  });

  const kv = env.BOT_STATE;
  const guildId = env.DISCORD_GUILD_ID;
  const channelName = env.DISCORD_CHANNEL_NAME || "active-session";

  let channelId: string | null = null;
  await step("sessionChannel", async () => {
    const channel = await ensureSessionChannel(kv, token, guildId, channelName);
    if (channel.adopted) {
      await clearChannel(token, channel.id);
      await postMessage(token, channel.id, idleCard());
    }
    channelId = channel.id;
  });
  if (!channelId) return;
  const id: string = channelId;

  await step("channelCleanup", () => cleanupLeftoverChannels(kv, token, guildId, channelName, id));

  // A 404 on the session channel means someone deleted it; the next tick adopts or creates one.
  const inChannel = (run: () => Promise<void>) => async () => {
    try {
      await run();
    } catch (e) {
      if (e instanceof DiscordApiError && e.status === 404) await forgetSessionChannel(kv);
      throw e;
    }
  };

  const sql = connect(env);
  try {
    await step(
      "sessionCard",
      inChannel(async () => {
        const session = await latestSession(sql);
        if (session) await ensurePlaceholderCard(sql, token, session, id);
      })
    );

    await step("finalizeCards", () => finalizePendingCards(sql, token));

    await step("announceArticles", async () => {
      if (!env.DISCORD_NEWS_CHANNEL_ID) return;
      await announceArticles(sql, token, env.DISCORD_NEWS_CHANNEL_ID, env.SITE_URL);
    });

    await step(
      "idleChannel",
      inChannel(async () => {
        if (!(await idleDue(sql))) return;
        await clearChannel(token, id);
        await postMessage(token, id, idleCard());
        await markFinishedCleared(sql);
      })
    );
  } finally {
    await sql.end();
  }
}

/** Matches the second entry in `wrangler.jsonc`'s `triggers.crons` — everything else is the per-minute tick. */
const HOURLY_CRON = "0 * * * *";

export default {
  fetch: app.fetch,
  scheduled(event, env, ctx) {
    ctx.waitUntil(event.cron === HOURLY_CRON ? hourlyTick(env) : tick(env));
  },
} satisfies ExportedHandler<BotEnv>;
