# Plan: simplify the Cloudflare deployment

Goal: fewer moving parts. Two Workers instead of four, one `wrangler.jsonc`
per Worker holding every non-secret setting, secrets as plain Worker secrets,
and deploys that are gated by tests and only fire for the code that changed.

## Target state

| | Today | After |
|---|---|---|
| Workers | `formula1-web`, `-bot`, `-auth`, `-news` | `formula1-web` (dashboard + bot + auth), `formula1-news` |
| Builds | 4 connections, watch `*`, no tests | 2 connections, scoped watch paths, `npm ci && npm test && npm run typecheck` |
| Access | App destination = the `formula1-web` Worker | App destination = hostname, plus Bypass apps for `/bot` and `/auth` |
| Secrets | Secrets Store, `store_id` in 4 bindings | Worker secrets, names listed in `secrets.required` |
| KV | hard-coded id in 3 configs | one binding, no id (auto-provisioned) |
| Settings | spread over 4 configs, hostname ×5 | one `vars` block in `web/wrangler.jsonc`, hostname ×2 (route, `PUBLIC_ORIGIN`) |
| `Env` types | hand-written per Worker | generated from `wrangler.jsonc` |

`news` stays separate. It has no route, no Access, no KV and no secrets; the
Hyperdrive id is the only thing it shares, so merging it buys almost nothing.

## Ground rules for the implementing agent

- Every Cloudflare and GitHub action goes through their MCP servers. See
  CLAUDE.md, "Tools: MCP servers first".
- **Ask the user before each live change** (Access, build triggers, Worker
  deletion, secrets). Each phase lists them.
- The curl checks in phases 1–3 are cutover gates, not tests: run them at
  the point they appear. Code verification (tests, typecheck) runs once at the
  end of each phase that changes code.
- Don't push code until its phase says so; a push to `master` deploys.

## Facts already verified (2026-12-10)

- The Access app "Formula 1 Web" (AUD `329cad2e…`, matches `ACCESS_POLICY_AUD`)
  has destination `{type: "worker", worker_id: <formula1-web tag>}`. That is
  why `/bot*` and `/auth*` (served by other Workers) skip the login.
- All four Workers Builds triggers: branch `master`, `path_includes: ["*"]`,
  build `npm install` (auth: empty), deploy `npx wrangler deploy`, caching off.
  Read and update them via `/accounts/{id}/builds/workers/{worker_tag}/triggers`.
- Build watch paths are relative to the repository root and `*` matches across
  `/` (docs example: `project-a/*, packages/*`).
- Auto-provisioning (wrangler ≥ 4.45; repo has 4.124) covers KV but not
  Hyperdrive or the Secrets Store. Each Worker provisions its own resource
  (named after the Worker), which is why the shared `BOT_STATE` can't use it today.
- `secrets.required` in `wrangler.jsonc` makes `wrangler deploy` fail when a
  listed secret isn't set, makes `wrangler dev` load only those keys from
  `.env`/`.dev.vars`, and drives `wrangler types`.
- **Service tokens can't replace Bypass.** A service token needs
  `CF-Access-Client-Id`/`-Secret` headers on the request. Discord's interaction
  webhooks can't be configured to send headers, and `/auth/*` is called by a
  not-yet-logged-in browser and by Access itself.

## Phase 1 — move Access to the hostname (no code)

Live changes (ask first):

1. Create two self-hosted Access apps, each with one policy
   `decision: "bypass"`, `include: [{everyone: {}}]`:
   - "Formula 1 Bot": destinations `f1.crunchypancake.com/bot` and
     `f1.crunchypancake.com/bot/*`
   - "Formula 1 Auth": destinations `f1.crunchypancake.com/auth` and
     `f1.crunchypancake.com/auth/*`

   Docs: "Bypass a public endpoint" (Access common policies) and "Application
   paths" (a more specific path takes precedence and inherits nothing).
2. **Edit** the existing "Formula 1 Web" app (don't recreate it, which would
   change its AUD) to destination `{type: "public", uri: "f1.crunchypancake.com"}`.

Gate, run right after step 2:

```sh
for p in / /api/health /bot /bot/health /auth/jwks /auth/.well-known/openid-configuration; do
  printf '%-45s ' "$p"; curl -sS -o /dev/null -w '%{http_code}\n' "https://f1.crunchypancake.com$p"
done
# expect 302 for / and /api/health; 200 for everything under /bot and /auth
```

Then ask the user to log in through Discord in a private window and open `/me`.
If any check fails, change "Formula 1 Web" back to the Worker destination
(rollback is that one edit), and stop. The rest of the plan depends on this phase.

## Phase 2 — merge `bot` and `auth` into `web`

Keep the Worker name `formula1-web`, the `web/` directory and its build
connection; that keeps the custom domain, the Access AUD and the trigger as they
are. This phase is a code move only: secrets stay in the Secrets Store and the KV
id stays hard-coded until phase 3, so it can be rolled back by redeploying.

Code:

1. Move `bot/src/*` → `web/worker/bot/`, `auth/src/*` → `web/worker/auth/`,
   `bot/test/*` → `web/test/bot/`, `auth/test/*` → `web/test/auth/`. Turn each
   one's `index.ts` from a default-exported app into an exported `Hono` sub-app
   (and, for bot, exported `tick`/`hourlyTick`). Their handler paths already
   start with `/bot` and `/auth`, so mount them with `app.route("/", botApp)` and
   `app.route("/", authApp)` in `web/worker/index.ts`. `web/public/` has no
   `bot/` or `auth/` entries, so static assets can't shadow them.
2. `web/worker/index.ts` default export becomes
   `{ fetch: app.fetch, scheduled }`, with bot's `scheduled` (the
   `HOURLY_CRON` branch) unchanged.
3. Merge `web/wrangler.jsonc`: add bot's `triggers.crons`, bot's and auth's
   `vars`, and all `secrets_store_secrets`. Don't carry over their `routes`;
   the custom domain serves `/bot*` and `/auth*` once the old Workers are gone.
   `ACCESS_TEAM_DOMAIN` exists in both `web` (with `https://`) and `auth`
   (bare) under the same name, so normalise it here: keep the bare
   `<team>.cloudflareaccess.com` and have `web`'s JWT check prepend `https://`.
4. One `Env`: `WebEnv` gains the bot and auth bindings (temporary, replaced by
   generated types in phase 4).
5. One KV roster reader: `web/worker/discordRoster.ts` and
   `auth/members.ts` both re-read `members:v1`. Fold them into
   `bot/discord/memberStore.ts` as `memberNickname`/`isGuildMember` (keeping
   fail-closed for membership) and delete the copies.
6. Delete `bot/` and `auth/`, remove them from root `package.json` workspaces,
   then run `npm install` to refresh the lockfile. Add any of their dependencies
   `web` lacks.
7. Verify: `npm test --workspaces`, `npm run typecheck --workspaces`.

Cutover. Order matters: until their routes are gone, the old Workers keep
serving `/bot*` and `/auth*`, and the old bot cron would double-post session cards.

1. (ask) Delete the Workers Builds triggers for `formula1-bot` and
   `formula1-auth`, so the push doesn't redeploy them. On the two that remain,
   set:
   - watch paths — `web`: `web/*`, `packages/*`, `package.json`,
     `package-lock.json`; `news`: the same with `news/*`.
   - build command
     `npm ci && npm test && npm test --workspace=@f1/db && npm run typecheck`
     (the shared package is tested by both builds), caching on. `npm ci` from
     a workspace member should use the root lockfile; confirm it in the first
     build log.
2. (ask) Clear `formula1-bot`'s cron:
   `PUT /accounts/{id}/workers/scripts/formula1-bot/schedules` with `[]`.
3. Push. Wait for the `formula1-web` build to succeed (`formula1-news` should
   build too, since the lockfile changed), then ask the user to open
   `/api/health` in a logged-in browser and expect 200.
4. (ask) Delete the `formula1-bot` and `formula1-auth` Worker scripts. That
   removes their routes, so `web` now serves `/bot*` and `/auth*`.
5. Gate: rerun the phase 1 curl loop, then ask the user to test a slash command
   in Discord and a fresh Discord login. Within 2 minutes a session card tick
   should appear in the `formula1-web` logs.

Rollback before step 4: re-add the bot cron and the triggers. After step 4:
revert the merge commit, then recreate the two Workers by pushing (requires
reconnecting their build triggers).

## Phase 3 — tidy the config

Standard wrangler split: non-secret settings are `vars` in `wrangler.jsonc`
(committed, deployed by every push); secrets are Worker secrets, set once on
the Worker and never in a file. `.env` stays what it is today, the
Docker stack's settings.

This needs the user: Secrets Store values can't be read back, so the four
secrets are re-issued. That also closes the open `access-client-secret` rotation.

1. `web/wrangler.jsonc`:
   - `vars` keeps the non-secret ids: `DISCORD_GUILD_ID`, `DISCORD_PUBLIC_KEY`,
     `DISCORD_OAUTH_CLIENT_ID`, `DISCORD_NEWS_CHANNEL_ID`, `ACCESS_TEAM_DOMAIN`,
     `ACCESS_POLICY_AUD`, `ACCESS_CLIENT_ID`, plus `PUBLIC_ORIGIN`
     (`https://f1.crunchypancake.com`) next to the route. Derive `SITE_URL`
     (= origin) and `OIDC_ISSUER` (= origin + `/auth`) from it, and drop
     `DISCORD_CHANNEL_NAME` (the code already defaults to `active-session`).
   - `secrets.required`: `DISCORD_BOT_TOKEN`, `DISCORD_OAUTH_CLIENT_SECRET`,
     `ACCESS_CLIENT_SECRET`, `OIDC_SIGNING_KEY`. Delete
     `secrets_store_secrets`.
   - `kv_namespaces: [{ "binding": "BOT_STATE" }]`, with no id.
   - Local dev reads the four secrets from `web/.dev.vars` (wrangler's own
     file; add `.dev.vars` to `.gitignore`, which lacks it today).
2. Code: Secrets Store bindings are `{ get(): Promise<string> }`; Worker
   secrets are plain strings. Replace the `.get()` calls and delete
   `SecretsStoreSecret`.
3. Rollout takes two pushes. Binding names are unique per Worker, so a Worker
   secret can't be added while a Secrets Store binding of the same name is
   still deployed, and
   `secrets.required` blocks a deploy until the secrets exist. Do it when no
   session is live: `/bot` and `/auth` are down between 3a and 3b (minutes).
   - 3a. Push steps 1–2 **without** `secrets.required`. The Worker deploys with
     the secrets unset.
   - 3b. (ask) The user re-issues the bot token and OAuth client secret in the
     Discord portal, picks a new access client secret and generates a P-256 key
     (DEPLOYMENT.md step 1), and enters each on `formula1-web` in the dashboard
     (Settings → Variables and Secrets), so the values never pass through chat.
     In the same sitting, update the Discord OIDC identity
     provider's client secret in Access to the new access client secret: until
     both match, logins fail.
   - 3c. Push `secrets.required`. From now on, a deploy with a missing secret
     fails and lists its name.
4. After deploy, check via MCP which KV namespace `BOT_STATE` is bound to.
   Either outcome is fine: the deploy may keep the existing one, or provision a
   new empty one that the next cron tick fills (logins fail for up to a minute
   while the roster is empty). Delete whichever namespace is unbound, and delete
   the now-unused Secrets Store secrets (ask).
5. Gate: phase 1 curl loop, Discord login, a slash command. A later docs-only
   push should trigger no build; check the build history.

## Phase 4 — generated types

1. Add a `types` npm script (Wrangler's type generator) to `web/` and `news/`,
   run it, and commit the generated `worker-configuration.d.ts`.
   Point `tsconfig.json` at it in place of `@cloudflare/workers-types`.
2. Delete hand-written `WebEnv`/`BotEnv`/`AuthEnv`/`NewsEnv` and use `Env`.
   `@f1/db` keeps its minimal `{ HYPERDRIVE }` interface; the generated `Env` satisfies it.
   Delete `web/test/bot/env.d.ts` (moved there in phase 2); its declaration
   merge is redundant once `Env` is generated.
3. Verify: tests and typecheck, then push.

## Phase 5 — docs (with each phase, not after)

Write steady state only (user rule: no "used to"/"instead of"):

- CLAUDE.md: component table (`bot`/`auth` become parts of `web`); the
  "Deployment" section (two Workers, watch paths, tests gate builds); Workers
  section paths (`web/worker/bot/`, `web/worker/auth/`); the Access paragraph
  (hostname app plus Bypass apps for `/bot` and `/auth`); the `BOT_STATE` and
  secrets paragraphs; "`npm test --workspaces` runs all five" → three.
- DEPLOYMENT.md: a "Deploy your own" section in order: Tunnel + VPC service →
  Hyperdrive → edit `web/wrangler.jsonc` (hostname, Hyperdrive id, `vars`) → set the four secrets in the dashboard → connect two Workers
  Builds triggers (settings above) → Access apps → Discord portal URLs. Drop
  the Secrets Store and KV ids from the resource table.
- README: component table and diagram.
- Memory `deploy_via_git_push.md`: Worker list.

## Not in scope (possible follow-ups)

- `bot`'s and `web`'s `queries/` overlap (sessions, timeline, tracks,
  entries). Now that both live in one package, merge the ones with identical
  semantics. That's a separate PR, after the cutover has settled.
