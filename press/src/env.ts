import type { Env } from "@f1/db";

/** Same shape as the bot's Secrets Store binding: async `get()`. */
export interface SecretsStoreSecret {
  get(): Promise<string>;
}

/** The slice of the Workers AI binding the writer uses; kept narrow so tests can fake it. */
export interface TextModel {
  run(model: string, input: { messages: ChatMessage[]; max_tokens: number }, options?: { gateway?: { id: string } }): Promise<unknown>;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface PressEnv extends Env {
  AI: TextModel;
  RACE_ARTICLE: Workflow<RaceArticleParams>;
  DISCORD_BOT_TOKEN: SecretsStoreSecret;
  ARTICLE_MODEL: string;
  AI_GATEWAY_ID: string;
  SITE_URL: string;
  NEWS_CHANNEL_ID: string;
  /** "on" publishes and posts to Discord; anything else saves drafts only. */
  ANNOUNCE: string;
}

export interface RaceArticleParams {
  weekendLink: string;
}

/** The message the listener publishes to the race-finished queue. */
export interface RaceFinishedMessage {
  session_uid: string;
  classified_at: string;
}
