const API_BASE = "https://discord.com/api/v10";

export class DiscordError extends Error {
  constructor(method: string, path: string, readonly status: number, body: string) {
    super(`Discord API ${method} ${path} -> ${status}: ${body}`);
  }
}

async function call<T>(token: string, method: string, path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new DiscordError(method, path, res.status, await res.text());
  return res.json<T>();
}

export interface Announcement {
  headline: string;
  standfirst: string;
  url: string;
}

/** Headline, standfirst and the link; the embed's title links to the article. */
function payload(a: Announcement) {
  return {
    content: "",
    embeds: [{ title: a.headline, url: a.url, description: a.standfirst }],
    allowed_mentions: { parse: [] },
  };
}

/** Posts a new message, or edits the earlier one when the weekend is republished. Returns the message id. */
export async function announce(token: string, channelId: string, a: Announcement, existingMessageId: string | null): Promise<string> {
  if (existingMessageId) {
    const edited = await call<{ id: string }>(token, "PATCH", `/channels/${channelId}/messages/${existingMessageId}`, payload(a)).catch(
      (e) => (e instanceof DiscordError && e.status === 404 ? null : Promise.reject(e))
    );
    if (edited) return edited.id;
  }
  const posted = await call<{ id: string }>(token, "POST", `/channels/${channelId}/messages`, payload(a));
  return posted.id;
}
