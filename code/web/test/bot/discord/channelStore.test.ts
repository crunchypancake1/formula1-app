import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { env } from "cloudflare:test";
import {
  cleanupLeftoverChannels,
  ensureSessionChannel,
  isLeftoverChannel,
} from "../../../worker/bot/discord/channelStore";
import { clearChannel } from "../../../worker/bot/discord/client";

const GUILD = "guild-1";
const NAME = "active-session";

type Channel = { id: string; name: string; type: number };

/** Routes stubbed Discord calls by method + path; records every call. */
function stubDiscord(routes: Record<string, (body: unknown) => unknown>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const key = `${init?.method ?? "GET"} ${u.pathname.replace("/api/v10", "")}`;
    calls.push(key);
    const route = Object.entries(routes).find(([k]) => key.startsWith(k));
    const result = route ? route[1](init?.body ? JSON.parse(init.body as string) : undefined) : null;
    return result === undefined
      ? new Response(null, { status: 204 })
      : new Response(JSON.stringify(result), { status: 200 });
  });
  return calls;
}

const kv = () => env.BOT_STATE;

beforeEach(async () => {
  await kv().delete("channel:v1");
  await kv().delete("channelCleanup:v1");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isLeftoverChannel", () => {
  const text = (id: string, name: string): Channel => ({ id, name, type: 0 });

  it("matches duplicate session channels and per-weekend archives", () => {
    expect(isLeftoverChannel(text("2", NAME), NAME, "1")).toBe(true);
    expect(isLeftoverChannel(text("3", "archive-monza-2026-08-23"), NAME, "1")).toBe(true);
    expect(isLeftoverChannel(text("4", "archive-weekend-unknown"), NAME, "1")).toBe(true);
  });

  it("keeps the session channel, other channels, and non-text channels", () => {
    expect(isLeftoverChannel(text("1", NAME), NAME, "1")).toBe(false);
    expect(isLeftoverChannel(text("5", "general"), NAME, "1")).toBe(false);
    expect(isLeftoverChannel(text("6", "archive-notes"), NAME, "1")).toBe(false);
    expect(isLeftoverChannel({ id: "7", name: NAME, type: 2 }, NAME, "1")).toBe(false);
  });
});

describe("ensureSessionChannel", () => {
  it("adopts an existing channel by name and remembers it", async () => {
    const calls = stubDiscord({ "GET /guilds": () => [{ id: "9", name: NAME, type: 0 }] });

    expect(await ensureSessionChannel(kv(), "t", GUILD, NAME)).toEqual({ id: "9", adopted: true });
    expect(await ensureSessionChannel(kv(), "t", GUILD, NAME)).toEqual({ id: "9", adopted: false });
    expect(calls).toEqual([`GET /guilds/${GUILD}/channels`]);
  });

  it("creates the channel when none exists", async () => {
    const calls = stubDiscord({
      "GET /guilds": () => [],
      "POST /guilds": () => ({ id: "10", name: NAME, type: 0 }),
    });

    expect(await ensureSessionChannel(kv(), "t", GUILD, NAME)).toEqual({ id: "10", adopted: true });
    expect(calls).toContain(`POST /guilds/${GUILD}/channels`);
  });
});

describe("cleanupLeftoverChannels", () => {
  it("deletes leftovers, then stops listing once none remain", async () => {
    const calls = stubDiscord({
      "GET /guilds": () => [
        { id: "1", name: NAME, type: 0 },
        { id: "2", name: NAME, type: 0 },
        { id: "3", name: "archive-monza-2026-08-23", type: 0 },
        { id: "4", name: "general", type: 0 },
      ],
      "DELETE /channels": () => undefined,
    });

    await cleanupLeftoverChannels(kv(), "t", GUILD, NAME, "1");
    expect(calls.filter((c) => c.startsWith("DELETE"))).toEqual([
      "DELETE /channels/2",
      "DELETE /channels/3",
    ]);

    calls.length = 0;
    await cleanupLeftoverChannels(kv(), "t", GUILD, NAME, "1");
    expect(calls).toEqual([]);
  });
});

describe("clearChannel", () => {
  it("bulk-deletes recent messages until the channel is empty", async () => {
    const recentId = (offsetMs: number) =>
      ((BigInt(Date.now() - offsetMs) - 1420070400000n) << 22n).toString();
    const pages = [[{ id: recentId(1000) }, { id: recentId(2000) }], []];
    let bulk: unknown;
    stubDiscord({
      "GET /channels": () => pages.shift(),
      "POST /channels": (body) => {
        bulk = body;
        return undefined;
      },
    });

    await clearChannel("t", "c1");
    expect(bulk).toEqual({ messages: [recentId(1000), recentId(2000)].map(() => expect.any(String)) });
  });
});
