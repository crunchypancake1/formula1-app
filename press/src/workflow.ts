import { connect } from "@f1/db";
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { rememberMessage, saveArticle, type ArticleStatus } from "./articles";
import { announce } from "./discord";
import type { PressEnv, RaceArticleParams } from "./env";
import { buildFacts } from "./facts";
import type { WeekendFacts } from "./types";
import { loadWeekend } from "./weekend";
import { clean, review, writeFirst, writeRevision, type Checked } from "./writer";

const MAX_REVISIONS = 2;
/** Cars restart and classifications get re-derived for a few minutes after the flag. */
const DEFAULT_SETTLE_MINUTES = 10;
const STEP_RETRY = { retries: { limit: 3, delay: "10 seconds", backoff: "exponential" } } as const;

export class RaceArticle extends WorkflowEntrypoint<PressEnv, RaceArticleParams & { settleMinutes?: number }> {
  async run(event: WorkflowEvent<RaceArticleParams & { settleMinutes?: number }>, step: WorkflowStep) {
    const { weekendLink, settleMinutes = DEFAULT_SETTLE_MINUTES } = event.payload;
    const env = this.env;

    if (settleMinutes > 0) await step.sleep("let the weekend settle", `${settleMinutes} minutes`);

    const weekend = await step.do("build facts", STEP_RETRY, async (): Promise<WeekendFacts> => {
      const sql = connect(env);
      try {
        return buildFacts(await loadWeekend(sql, weekendLink));
      } finally {
        await sql.end();
      }
    });

    let raw = await step.do("write draft", STEP_RETRY, () => writeFirst(env, weekend.facts));
    let checked: Checked = review(raw, weekend.facts);

    for (let attempt = 1; attempt <= MAX_REVISIONS && checked.problems.length > 0; attempt++) {
      const previous = checked;
      raw = await step.do(`revise ${attempt}`, STEP_RETRY, () => writeRevision(env, weekend.facts, previous));
      checked = review(raw, weekend.facts);
    }

    if (!checked.draft) throw new Error(`No usable article for ${weekendLink}: ${checked.problems.join(" ")}`);
    const draft = clean(checked.draft);
    const status: ArticleStatus = checked.problems.length > 0 ? "needs_review" : env.ANNOUNCE === "on" ? "published" : "draft";

    const saved = await step.do("save article", STEP_RETRY, async () => {
      const sql = connect(env);
      try {
        return await saveArticle(sql, weekend, draft, status, env.ARTICLE_MODEL, checked.problems);
      } finally {
        await sql.end();
      }
    });

    if (saved.status === "published" && env.NEWS_CHANNEL_ID) {
      await step.do("post link in Discord", STEP_RETRY, async () => {
        const token = await env.DISCORD_BOT_TOKEN.get();
        const messageId = await announce(
          token,
          env.NEWS_CHANNEL_ID,
          { headline: draft.headline, standfirst: draft.standfirst, url: `${env.SITE_URL}/news/${saved.slug}` },
          saved.discord_message_id
        );
        const sql = connect(env);
        try {
          await rememberMessage(sql, saved.id, messageId);
        } finally {
          await sql.end();
        }
      });
    }

    return { slug: saved.slug, status: saved.status, problems: checked.problems };
  }
}
