# press

The Worker that writes the race reports shown on `/news`.

```
listener ──▶ Queue race-finished ──▶ press (queue consumer) ──▶ Workflow race-article
                                                                  1 wait 10 minutes
                                                                  2 build facts (Hyperdrive)
                                                                  3 write draft (Workers AI via AI Gateway)
                                                                  4 check numbers, revise up to twice
                                                                  5 save to press.articles
                                                                  6 post the link in Discord
```

Postgres cannot publish events to Cloudflare, so the listener sends one message
when a race is classified (`listener/services/race_events.py`). The consumer
ignores sprints, races older than three days and weekends that already have an
article, and uses the weekend as the Workflow instance id, so a restarted race
never produces a second article.

## Number check

The writer gets a numbered list of facts and must cite them (`[[f12]]`). Every
number in a paragraph has to appear in a fact that paragraph cites
(`src/checker.ts`). A failing draft is sent back at most twice; if it still
fails the article is saved as `needs_review` and nothing is posted.

## Configuration (`wrangler.jsonc`)

| Var | Meaning |
|---|---|
| `ARTICLE_MODEL` | Workers AI model id |
| `AI_GATEWAY_ID` | AI Gateway the calls go through (logs, spend limit) |
| `NEWS_CHANNEL_ID` | Discord channel for the link |
| `SITE_URL` | Base URL used in the link |
| `ANNOUNCE` | `on` publishes and posts; anything else saves `draft` only |

Listener settings (`.env`): `CF_ACCOUNT_ID`, `PRESS_QUEUE_ID`, `PRESS_QUEUE_TOKEN`
(an API token with only *Queues Edit*). Nothing is sent when they are unset.

## Writing a report by hand

```
npx wrangler workflows trigger race-article '{"weekendLink": "<weekend_link>", "settleMinutes": 0}'
```

League points are in `src/league.ts` (sprint points are an assumption).
