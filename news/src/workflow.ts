import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { connect } from "@f1/db";
import { generate } from "./generate";
import { markFailed, saveArticle } from "./queries";
import type { NewsEnv } from "./env";

const RETRY = { retries: { limit: 3, delay: "10 seconds", backoff: "exponential" } } as const;

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export class RaceArticle extends WorkflowEntrypoint<NewsEnv, { sessionUid: string }> {
  async run(event: WorkflowEvent<{ sessionUid: string }>, step: WorkflowStep) {
    const { sessionUid } = event.payload;
    const open = () => connect(this.env);

    try {
      const article = await generate({ env: this.env, step, connect: open, sessionUid });
      await step.do("save", RETRY, async () => {
        const sql = open();
        try {
          await saveArticle(sql, sessionUid, article);
        } finally {
          await sql.end();
        }
      });
    } catch (e) {
      await step.do("mark failed", RETRY, async () => {
        const sql = open();
        try {
          await markFailed(sql, sessionUid, message(e));
        } finally {
          await sql.end();
        }
      });
      throw e;
    }
  }
}
