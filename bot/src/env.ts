import type { Env } from "@f1/db";

/**
 * A Secrets Store binding's runtime shape: async `get()`, not a plain string
 * like a `vars` entry — see https://developers.cloudflare.com/secrets-store/.
 */
export interface SecretsStoreSecret {
  get(): Promise<string>;
}

/** Adds the bot's Discord-specific bindings on top of the shared `@f1/db` Env. */
export interface BotEnv extends Env {
  DISCORD_GUILD_ID: string;
  /**
   * The application's Ed25519 public key, used to verify inbound interactions
   * and webhook events (`discord/verify.ts`). Public by design — it only ever
   * verifies — so it lives in `vars`, not the Secrets Store.
   */
  DISCORD_PUBLIC_KEY: string;
  /** Defaults to "active-session" if unset — see `wrangler.jsonc`. */
  DISCORD_CHANNEL_NAME: string;
  /** Where race reports are announced; empty disables the announcement step. */
  DISCORD_NEWS_CHANNEL_ID: string;
  /** Origin of the dashboard, for the links in announcements. */
  SITE_URL: string;
  DISCORD_BOT_TOKEN: SecretsStoreSecret;
  /**
   * Small, slow-moving Discord bookkeeping that has no business in Postgres —
   * the registered-command fingerprint (`discord/commands.ts`), the guild
   * roster (`discord/memberStore.ts`) and the session channel id
   * (`discord/channelStore.ts`).
   */
  BOT_STATE: KVNamespace;
}
