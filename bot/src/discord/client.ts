/**
 * Plain `fetch` wrapper over the Discord REST API — no gateway connection.
 * Everything here is an outbound call we initiate (confirmed against
 * `/discord/discord-api-docs`); the inbound direction — interactions and
 * webhook events Discord POSTs to us — lives in `interactions.ts`/`events.ts`
 * and shares `verify.ts`.
 */

const API_BASE = "https://discord.com/api/v10";

const GUILD_TEXT_CHANNEL_TYPE = 0;

export interface DiscordChannel {
  id: string;
  name: string;
  type: number;
}

export interface DiscordMessage {
  id: string;
  channel_id: string;
}

export interface DiscordRole {
  id: string;
  name: string;
  color: number;
}

export interface DiscordMember {
  user: { id: string; username: string; global_name: string | null; avatar: string | null };
  nick: string | null;
  roles: string[];
  joined_at: string;
}

export class DiscordApiError extends Error {
  constructor(method: string, path: string, readonly status: number, body: string) {
    super(`Discord API ${method} ${path} -> ${status}: ${body}`);
  }
}

async function discordFetch<T>(
  token: string,
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bot ${token}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!res.ok) {
    throw new DiscordApiError(method, path, res.status, await res.text());
  }

  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export function createChannel(
  token: string,
  guildId: string,
  name: string,
  parentId?: string
): Promise<DiscordChannel> {
  return discordFetch<DiscordChannel>(token, "POST", `/guilds/${guildId}/channels`, {
    name,
    type: GUILD_TEXT_CHANNEL_TYPE,
    parent_id: parentId ?? null,
  });
}

export function listChannels(token: string, guildId: string): Promise<DiscordChannel[]> {
  return discordFetch<DiscordChannel[]>(token, "GET", `/guilds/${guildId}/channels`);
}

export function deleteChannel(token: string, channelId: string): Promise<void> {
  return discordFetch<void>(token, "DELETE", `/channels/${channelId}`);
}

/** Bulk delete rejects messages older than this, so those go one at a time. */
const BULK_DELETE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000 - 60_000;
const DISCORD_EPOCH_MS = 1420070400000n;
const MAX_CLEAR_PAGES = 5;

function snowflakeTime(id: string): number {
  return Number((BigInt(id) >> 22n) + DISCORD_EPOCH_MS);
}

/** Deletes every message in the channel, up to `MAX_CLEAR_PAGES` pages of 100 per call. */
export async function clearChannel(token: string, channelId: string): Promise<void> {
  for (let page = 0; page < MAX_CLEAR_PAGES; page++) {
    const messages = await discordFetch<DiscordMessage[]>(
      token,
      "GET",
      `/channels/${channelId}/messages?limit=100`
    );
    if (messages.length === 0) return;

    const cutoff = Date.now() - BULK_DELETE_MAX_AGE_MS;
    const recent = messages.filter((m) => snowflakeTime(m.id) > cutoff).map((m) => m.id);
    const old = messages.filter((m) => snowflakeTime(m.id) <= cutoff).map((m) => m.id);

    if (recent.length >= 2) {
      await discordFetch<void>(token, "POST", `/channels/${channelId}/messages/bulk-delete`, {
        messages: recent,
      });
    } else {
      old.push(...recent);
    }
    for (const id of old) {
      await discordFetch<void>(token, "DELETE", `/channels/${channelId}/messages/${id}`);
    }
  }
}

export function listRoles(token: string, guildId: string): Promise<DiscordRole[]> {
  return discordFetch<DiscordRole[]>(token, "GET", `/guilds/${guildId}/roles`);
}

const MEMBER_PAGE_SIZE = 1000;

/**
 * Pages through the full roster via `after`-cursor pagination — a page
 * shorter than the page size is how the REST API signals the last one, there
 * being no separate "has more" field.
 */
export async function listMembers(token: string, guildId: string): Promise<DiscordMember[]> {
  const members: DiscordMember[] = [];
  let after = "0";

  for (;;) {
    const page = await discordFetch<DiscordMember[]>(
      token,
      "GET",
      `/guilds/${guildId}/members?limit=${MEMBER_PAGE_SIZE}&after=${after}`
    );
    members.push(...page);
    if (page.length < MEMBER_PAGE_SIZE) break;
    after = page[page.length - 1].user.id;
  }

  return members;
}

export function createRole(
  token: string,
  guildId: string,
  name: string,
  color: number
): Promise<DiscordRole> {
  return discordFetch<DiscordRole>(token, "POST", `/guilds/${guildId}/roles`, {
    name,
    color,
  });
}

export function postMessage(
  token: string,
  channelId: string,
  content: string
): Promise<DiscordMessage> {
  return discordFetch<DiscordMessage>(token, "POST", `/channels/${channelId}/messages`, {
    content,
  });
}

export interface DiscordEmbed {
  title: string;
  url: string;
  description: string;
  color: number;
  footer: { text: string };
}

/** An embed-only post; `allowed_mentions` is empty so nothing in the text pings. */
export function postEmbed(token: string, channelId: string, embed: DiscordEmbed): Promise<DiscordMessage> {
  return discordFetch<DiscordMessage>(token, "POST", `/channels/${channelId}/messages`, {
    embeds: [embed],
    allowed_mentions: { parse: [] },
  });
}

export function editMessage(
  token: string,
  channelId: string,
  messageId: string,
  content: string
): Promise<DiscordMessage> {
  return discordFetch<DiscordMessage>(
    token,
    "PATCH",
    `/channels/${channelId}/messages/${messageId}`,
    { content }
  );
}

/** The bot token already identifies the app, so its id needs no `var`. */
export async function currentApplicationId(token: string): Promise<string> {
  const app = await discordFetch<{ id: string }>(token, "GET", "/applications/@me");
  return app.id;
}

/**
 * Full overwrite of the guild's command list. Guild-scoped, not global:
 * these appear instantly where global commands take up to an hour.
 */
export function putGuildCommands(
  token: string,
  applicationId: string,
  guildId: string,
  commands: unknown[]
): Promise<Array<{ id: string; name: string }>> {
  return discordFetch(
    token,
    "PUT",
    `/applications/${applicationId}/guilds/${guildId}/commands`,
    commands
  );
}

/** Follow-ups authenticate with the interaction token, so no `Authorization` header. */
async function interactionWebhook<T>(
  method: string,
  applicationId: string,
  interactionToken: string,
  path: string,
  body: unknown
): Promise<T> {
  const url = `${API_BASE}/webhooks/${applicationId}/${interactionToken}${path}`;
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new DiscordApiError(method, url, res.status, await res.text());
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

/** Fills in the loading state left by a deferred (type 5) response. */
export function editInteractionResponse(
  applicationId: string,
  interactionToken: string,
  content: string
): Promise<DiscordMessage> {
  return interactionWebhook(
    "PATCH",
    applicationId,
    interactionToken,
    "/messages/@original",
    { content }
  );
}

/** Sends an additional message after the initial response has been used up. */
export function followUpInteraction(
  applicationId: string,
  interactionToken: string,
  content: string,
  flags?: number
): Promise<DiscordMessage> {
  return interactionWebhook("POST", applicationId, interactionToken, "", { content, flags });
}
