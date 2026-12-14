# Deployment

## Cloudflare resources

| Resource | Name | ID |
|---|---|---|
| Cloudflare Tunnel | `Home Network` | `9e35418e-b4db-4925-a652-3869c4f5c964` |
| Workers VPC service | `f1-postgres` | `019fed9e-c8cd-7672-bdbf-44b1cafbcddb` |
| Hyperdrive | `f1-db` | `ded8933c250e438cac3a2d76b2f97b5e` |

The tunnel predates this project and already has private network access to the
database host. Nothing about it is managed here.

`f1-postgres` targets `mediaserver.lan:7005`, resolved by the LAN router
(`192.168.8.1`) through the tunnel. The host's address comes from DHCP, and a
VPC service pinned to an IP breaks every Hyperdrive connection when it changes.

Hyperdrive query caching is **disabled** — the live view polls for fresh
telemetry frames and a cache would serve stale car positions.

### TLS

Hyperdrive requires TLS on the origin database. The local Postgres container
uses a self-signed certificate (`certs/server.crt` / `certs/server.key`, not
committed — see `docker-compose.yaml` for how it's mounted and enabled). The
`f1-postgres` VPC service has `--cert-verification-mode disabled`: Hyperdrive
configs backed by a Workers VPC service cannot be paired with a custom CA
certificate (`mtls cannot be used with service_id`), so certificate
verification is turned off at the VPC service layer instead. The connection
between Hyperdrive and the origin is still encrypted; only certificate
identity verification is skipped, which is acceptable here because the path
runs entirely over the private Cloudflare Tunnel, not the public internet.

To regenerate the cert locally:

```bash
mkdir -p certs
openssl req -new -x509 -days 3650 -nodes -text \
  -out certs/server.crt -keyout certs/server.key \
  -subj "/CN=f1-postgres"
chmod 600 certs/server.key
docker compose up -d postgres
```

## Local stack

```bash
cp .env.example .env    # set POSTGRES_PASSWORD
docker compose up -d
```

Two services: `postgres` (TimescaleDB, published on host port 7005) and
`listener` (applies `schema/run_schema.py` on startup, then captures UDP on
port 9999).

### UDP receive buffer

A full grid sends ~700 datagrams a second, and anything the socket's receive
buffer cannot hold is dropped by the kernel before the listener ever sees it —
silently, and counted only in `/proc/net/snmp`'s `RcvbufErrors`. The listener
asks for 16 MB, but `net.core.rmem_max` caps that at the host default of 208 KB
and the cap is not per-container, so raise it on the host:

```bash
echo 'net.core.rmem_max = 16777216' | sudo tee /etc/sysctl.d/60-f1-listener.conf
sudo sysctl --system
docker compose restart listener      # the size is fixed when the socket opens
```

The startup log line reports what was actually granted, and a `Kernel dropped N
datagram(s)` warning appears within 5s of any overflow.

### Resetting the database

There is no migration path (pre-1.0 schema churn is handled by recreation,
not `ALTER TABLE`). To wipe and rebuild with the current schema:

```bash
docker compose down -v      # drops the postgres_data volume
docker compose up -d --build
```

The init script recreates `f1_app` with the TimescaleDB extension and the
`identity`/`telemetry` schemas; the listener applies `schema/*.sql` on
startup. Hyperdrive holds no schema state (query caching is disabled and
`fetch_types` is off), so nothing on the Cloudflare side needs recreating.

## Workers

| Worker | Route | Health check |
|---|---|---|
| `formula1-web` (dashboard, bot, auth) | `f1.crunchypancake.com` | `GET /api/health`, `GET /bot/health` |
| `formula1-news` | *(none — cron + Workflow)* | *(none)* |

Each Worker deploys from `master` through its own Workers Builds connection.
The root directory is the Worker's folder, and the watch paths (relative to the
repo root) scope the build:

| Worker | Root directory | Watch paths |
|---|---|---|
| `formula1-web` | `/code/web/` | `code/web/*`, `code/packages/*`, `package.json`, `package-lock.json` |
| `formula1-news` | `/code/news/` | `code/news/*`, `code/packages/*`, `package.json`, `package-lock.json` |

Both use build command
`npm ci && npm test && npm test --workspace=@f1/db && npm run typecheck`, deploy
command `npx wrangler deploy`, and build caching on. A failing test or typecheck
fails the build and leaves the previous version live.

Each Worker's `wrangler.jsonc` holds every non-secret setting. Secrets are Worker
secrets, listed in `secrets.required`, so a deploy with one missing fails and
names it. Local `wrangler dev` reads them from `code/web/.dev.vars` (gitignored).
`npm run types` in the Worker directory regenerates the committed
`worker-configuration.d.ts` after any `wrangler.jsonc` change.

The health endpoints verify connectivity end to end (Worker → Hyperdrive →
tunnel → Postgres) and probe for F1 26 marker columns
(`code/packages/db/src/health.ts`), so they return 503 with the missing markers
listed if the database schema is stale.

### Access

Access protects the `f1.crunchypancake.com` hostname ("Formula 1 Web", destination
`f1.crunchypancake.com`). Two Bypass applications, each with one policy
`decision: bypass, include: everyone`, carve out the paths Access can't gate:

| Application | Destinations | Why |
|---|---|---|
| Formula 1 Bot | `f1.crunchypancake.com/bot`, `/bot/*` | Discord posts interactions and webhook events without Access headers |
| Formula 1 Auth | `f1.crunchypancake.com/auth`, `/auth/*` | Access's own IdP callback and the not-yet-signed-in browser |

A more specific path takes precedence over the hostname application. If login
loops or Discord's endpoint probe fails, check:

```sh
for p in / /api/health /bot /bot/health /auth/jwks /auth/.well-known/openid-configuration; do
  printf '%-45s ' "$p"; curl -sS -o /dev/null -w '%{http_code}\n' "https://f1.crunchypancake.com$p"
done
# 302 for / and /api/health; 200 for everything under /bot and /auth
```

### Settings and secrets

`vars` in `code/web/wrangler.jsonc`:

| Var | Value |
|---|---|
| `PUBLIC_ORIGIN` | the site origin; the OIDC issuer is `${PUBLIC_ORIGIN}/auth` |
| `DISCORD_GUILD_ID` | the target server |
| `DISCORD_PUBLIC_KEY` | Developer Portal → General Information; it only verifies signatures |
| `DISCORD_OAUTH_CLIENT_ID` | Developer Portal → OAuth2 |
| `DISCORD_NEWS_CHANNEL_ID` | where race reports are announced; empty disables it |
| `ACCESS_TEAM_DOMAIN` | bare `<team>.cloudflareaccess.com` |
| `ACCESS_POLICY_AUD` | the "Formula 1 Web" application's AUD tag |
| `ACCESS_CLIENT_ID` | an arbitrary string, also entered in the Access identity provider |

Worker secrets on `formula1-web` (dashboard → Settings → Variables and Secrets):

| Secret | Purpose |
|---|---|
| `DISCORD_BOT_TOKEN` | bot token with `Manage Channels`, `Send Messages`, `Manage Messages`, `Manage Roles` in the guild |
| `DISCORD_OAUTH_CLIENT_SECRET` | Discord OAuth2 code exchange |
| `ACCESS_CLIENT_SECRET` | an arbitrary string, entered in the Access identity provider; `/auth/token` checks incoming requests against it |
| `OIDC_SIGNING_KEY` | EC (ES256, P-256) PKCS8 private key PEM; RSA fails to import. `openssl ecparam -name prime256v1 -genkey -noout \| openssl pkcs8 -topk8 -nocrypt` |

`BOT_STATE` is a KV namespace with no id in `wrangler.jsonc`; the first deploy
provisions it. It holds the command fingerprint, the guild roster (`members:v1`) and
the session channel id (`channel:v1`). Clearing it makes the next tick rebuild them.

### Bot (`/bot`, cron)

Two Cron Triggers (`triggers.crons`): `* * * * *` posts and finalizes session
cards, registers slash commands, snapshots the guild roster to KV and announces
new race reports; `0 * * * *` reconciles team roles (`scheduled()` in
`worker/index.ts` branches on `event.cron`).

The one persistent channel the bot reuses for every session is named
`active-session`. Its id is cached in `BOT_STATE`; delete `channel:v1` to make the
bot re-adopt a channel by name. Other text channels with that name, and old
`archive-<track>-<date>` channels, are deleted 20 per tick.

`Manage Roles` lets the bot create the per-team roles, and the bot's own highest
role has to sit **above** the roles it manages in the guild's role list; Discord
refuses `POST /guilds/{id}/roles` for a position at or above the caller's own. A
`403` from the role step means that ordering is wrong.

Slash commands are POSTed by Discord to the Worker, so they need the public URL.
Two Developer Portal fields (General Information) point at it:

| Portal field | Value |
|---|---|
| Interactions Endpoint URL | `https://f1.crunchypancake.com/bot/interactions` |
| Event Webhooks URL (optional) | `https://f1.crunchypancake.com/bot/events` |

Saving either makes Discord probe it with a signed request that must be answered
correctly, then a corrupted one that must return `401`
(`worker/bot/discord/verify.ts`). The Worker must already be deployed, and
`DISCORD_PUBLIC_KEY` set, when you press Save. Slash commands register from the
cron tick within a minute of a deploy.

### Discord OIDC wrapper (`/auth`)

Cloudflare Access uses Discord server membership as an identity provider. `/auth`
runs the Discord OAuth flow, checks guild membership against the roster in
`BOT_STATE` (only as fresh as the last tick, up to a minute), then mints an `ES256`
JWT that Access consumes as an OIDC `id_token`. It never touches the database.

Zero Trust setup, in order:

1. Settings → Authentication → Add identity provider → OpenID Connect: Auth URL
   `https://f1.crunchypancake.com/auth/authorize`, Token URL `.../auth/token`,
   Certificate URL `.../auth/jwks`, Client ID/Secret = `ACCESS_CLIENT_ID` /
   `ACCESS_CLIENT_SECRET`.
2. Same page → the provider → Optional configurations → **OIDC Claims**: add
   `discord_id` and `preferred_username`. Without them `readViewer` returns `null`
   for every request and `/me` never shows a button.
3. Discord Developer Portal → OAuth2 → add redirect URI
   `https://f1.crunchypancake.com/auth/callback`.
4. Access Policy: "Login Method is Discord". Guild membership is enforced inside
   `/auth` before any code is minted, so no email allowlist is needed.

### Personal driver view (`/me`)

`worker/access.ts` verifies the Access JWT against `ACCESS_TEAM_DOMAIN` and
`ACCESS_POLICY_AUD`, reads the viewer's Discord id from its `custom` claim, and
matches it to a driver by Discord handle and server nickname (the nickname comes
from the `BOT_STATE` roster).

### Race reports (`formula1-news`)

`formula1-news` has no route and no public surface. A `* * * * *` Cron Trigger
finds finished league races with no article, and a Workflow (`race-article`)
generates and saves each one to `news.articles`. `web` serves `/news` and
`/news/:slug`; the bot announces new articles on its minute tick.
`news.articles` is created by the listener's schema run.

`PLANNER_MODEL` and `WRITER_MODEL` are `vars` in `code/news/wrangler.jsonc`. The
`f1-news` AI Gateway logs every prompt and response with its cost.

If an article is missing, start with
`SELECT session_uid, status, error, announced_at FROM news.articles` in `f1_app`:
no row means the cron never claimed the race (it needs a main race whose `SEND` event is
3 minutes to 24 hours old, with a `race_classification`), `failed` carries the reason in
`error`, and `published` with no page points at `web`. Worker runs, Workflow instances and
build logs are reachable through the Cloudflare connector. Reasoning models can spend the
whole token budget and return empty text, so check `maxTokens` before the prompt.

## Deploy your own

1. Cloudflare Tunnel with private network access to the database host, and a
   Workers VPC service targeting its hostname and port (see Cloudflare resources).
2. Hyperdrive config over that VPC service, query caching off.
3. Edit `code/web/wrangler.jsonc` and `code/news/wrangler.jsonc`: the route
   hostname, `PUBLIC_ORIGIN`, the Hyperdrive id and the `vars`.
4. Set the four Worker secrets on `formula1-web` (Settings → Variables and
   Secrets). The first deploy needs them, since `secrets.required` fails without.
5. Connect `formula1-web` and `formula1-news` to the repo in Workers Builds with
   the watch paths and build commands above.
6. Create the Access applications and identity provider (Access, Discord OIDC
   wrapper), then the Discord Developer Portal URLs (Bot).
