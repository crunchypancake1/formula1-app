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
| Settings | spread over 4 configs, hostname ×5 | one `vars` block in `code/web/wrangler.jsonc`, hostname ×2 (route, `PUBLIC_ORIGIN`) |
| `Env` types | hand-written per Worker | generated from `wrangler.jsonc` |

The repo has one `code/` folder holding `listener/`, `web/`, `news/` and
`packages/db/`; `schema/`, `scripts/`, `docker-compose.yaml` and the docs stay at the root.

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
- Don't push code until the cutover says so; a push to `master` deploys.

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

## Status (2026-12-14)

Done in the working tree, uncommitted and unpushed, tests and typecheck green:

- Layout: `listener/`, `web/`, `news/`, `packages/` moved under `code/`; root
  `package.json` workspaces, `docker-compose.yaml`, the listener Dockerfile and
  workflow, `.gitignore`, `.claude/rules` and the docs follow.
- Merge: `bot` is `code/web/worker/bot/` and `auth` is `code/web/worker/auth/`,
  mounted as Hono sub-apps in `worker/index.ts`, which also exports `scheduled`.
  The two roster readers are `isGuildMember`/`memberNickname` in
  `worker/bot/discord/memberStore.ts`. Tests live in `code/web/test/{bot,auth}/`.
- Config: one `code/web/wrangler.jsonc` (crons, `vars`, `secrets.required`,
  `BOT_STATE` without an id). Secrets are plain strings. `SITE_URL` and
  `OIDC_ISSUER` derive from `PUBLIC_ORIGIN`. `ACCESS_TEAM_DOMAIN` is bare, and
  `worker/access.ts` prepends `https://`. `DISCORD_CHANNEL_NAME` is gone.
- Types: `npm run types` in `code/web` and `code/news`; the generated
  `worker-configuration.d.ts` is committed and the hand-written env interfaces
  are deleted.
- Docs: CLAUDE.md, README, DEPLOYMENT.md and the deploy skill describe the end state.

Remaining, all live changes that need the user, in this order:

## Phase 1 — move Access to the hostname

Live changes (ask first):

1. Create two self-hosted Access apps, each with one policy
   `decision: "bypass"`, `include: [{everyone: {}}]`:
   - "Formula 1 Bot": destinations `f1.crunchypancake.com/bot` and
     `f1.crunchypancake.com/bot/*`
   - "Formula 1 Auth": destinations `f1.crunchypancake.com/auth` and
     `f1.crunchypancake.com/auth/*`
2. **Edit** the existing "Formula 1 Web" app (don't recreate it, which would
   change its AUD) to destination `{type: "public", uri: "f1.crunchypancake.com"}`.

Gate, right after step 2: the curl loop in DEPLOYMENT.md "Access" (302 for `/` and
`/api/health`, 200 under `/bot` and `/auth`), then the user logs in through Discord
in a private window and opens `/me`. On any failure, change "Formula 1 Web" back
to the Worker destination (one edit) and stop.

## Phase 2 — secrets

`formula1-web` has no Secrets Store bindings, so the four Worker secrets can be
set on it before the push. Secrets Store values can't be read back, so they are
re-issued; that also closes the open `access-client-secret` rotation. The user
enters each on `formula1-web` (Settings → Variables and Secrets) so the values
never pass through chat:

- `DISCORD_BOT_TOKEN`: reset in the Discord portal. The old bot stops working
  from this moment, until the cutover.
- `DISCORD_OAUTH_CLIENT_SECRET`: reset in the Discord portal. Same for the old `auth`.
- `ACCESS_CLIENT_SECRET`: a new random string; update the Discord OIDC identity
  provider's client secret in Access to match. Logins fail until both agree.
- `OIDC_SIGNING_KEY`: a new P-256 key (DEPLOYMENT.md "Settings and secrets").

To avoid the gap, do phase 2 and the cutover back to back, when no session is live.

## Phase 3 — cutover

Until their routes are gone the old Workers keep serving `/bot*` and `/auth*`,
and the old bot cron would double-post session cards.

1. (ask) Delete the Workers Builds triggers for `formula1-bot` and `formula1-auth`.
   On `formula1-web` and `formula1-news` set the watch paths and build command
   from DEPLOYMENT.md "Workers", root directories `/code/web/` and `/code/news/`, caching on.
2. (ask) Clear `formula1-bot`'s cron:
   `PUT /accounts/{id}/workers/scripts/formula1-bot/schedules` with `[]`.
3. Commit and push. Wait for the `formula1-web` build (`formula1-news` builds
   too, since the lockfile changed). Confirm `npm ci` from the repo root works in
   the first build log. Then the user opens `/api/health` logged in: 200.
4. (ask) Delete the `formula1-bot` and `formula1-auth` Worker scripts. Their routes
   go with them, so `web` serves `/bot*` and `/auth*`.
5. Gate: the curl loop, a slash command in Discord, a fresh Discord login, and a
   session card tick in the `formula1-web` logs within 2 minutes.
6. Check via MCP which KV namespace `BOT_STATE` is bound to. The deploy may keep
   the existing one or provision a new empty one that the next tick fills (logins
   fail for up to a minute while the roster is empty). Delete the unbound one and
   the unused Secrets Store secrets (ask).
7. A later docs-only push should trigger no build; check the build history.

Rollback before step 4: re-add the bot cron and the triggers. After step 4: revert
the merge commit and recreate the two Workers by pushing (needs reconnected
build triggers).

## Not in scope (possible follow-ups)

- `web`'s `worker/queries/` and `worker/bot/queries/` overlap (sessions, timeline,
  tracks, entries). Merge the ones with identical semantics in a separate PR,
  after the cutover has settled.
