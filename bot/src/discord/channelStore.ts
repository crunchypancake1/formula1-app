import { createChannel, deleteChannel, listChannels, type DiscordChannel } from "./client";

const CHANNEL_KEY = "channel:v1";
const CLEANUP_DONE_KEY = "channelCleanup:v1";
const GUILD_TEXT_CHANNEL_TYPE = 0;
/** Kept well under the Workers subrequest limit; Discord also rate-limits channel deletes. */
const MAX_DELETES_PER_TICK = 20;

const ARCHIVE_NAME = /^archive-[a-z0-9-]+-(\d{4}-\d{2}-\d{2}|unknown)$/;

export interface SessionChannel {
  id: string;
  /** True when this call created or adopted the channel, so its contents are unknown. */
  adopted: boolean;
}

export function isLeftoverChannel(channel: DiscordChannel, name: string, keepId: string): boolean {
  if (channel.type !== GUILD_TEXT_CHANNEL_TYPE || channel.id === keepId) return false;
  return channel.name === name || ARCHIVE_NAME.test(channel.name);
}

export async function ensureSessionChannel(
  kv: KVNamespace,
  token: string,
  guildId: string,
  name: string
): Promise<SessionChannel> {
  const stored = await kv.get(CHANNEL_KEY);
  if (stored) return { id: stored, adopted: false };

  const existing = (await listChannels(token, guildId)).find(
    (c) => c.type === GUILD_TEXT_CHANNEL_TYPE && c.name === name
  );
  const channel = existing ?? (await createChannel(token, guildId, name));
  await kv.put(CHANNEL_KEY, channel.id);
  await kv.delete(CLEANUP_DONE_KEY);
  return { id: channel.id, adopted: true };
}

/** The stored channel was deleted out from under us; the next tick adopts or creates another. */
export function forgetSessionChannel(kv: KVNamespace): Promise<void> {
  return kv.delete(CHANNEL_KEY);
}

/** Deletes duplicate session channels and old per-weekend archives, a batch per tick. */
export async function cleanupLeftoverChannels(
  kv: KVNamespace,
  token: string,
  guildId: string,
  name: string,
  keepId: string
): Promise<void> {
  if (await kv.get(CLEANUP_DONE_KEY)) return;

  const leftovers = (await listChannels(token, guildId)).filter((c) =>
    isLeftoverChannel(c, name, keepId)
  );
  const batch = leftovers.slice(0, MAX_DELETES_PER_TICK);
  for (const channel of batch) {
    await deleteChannel(token, channel.id);
  }

  const remaining = leftovers.length - batch.length;
  console.log(`channel cleanup: deleted ${batch.length}, ${remaining} remaining`);
  if (remaining === 0) await kv.put(CLEANUP_DONE_KEY, "1");
}
