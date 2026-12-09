import { connect } from "@f1/db";
import type { NewsEnv } from "./env";
import { claimArticle, markFailed, racesReady } from "./queries";
import { previewResponse } from "./preview";

export { RaceArticle } from "./workflow";

async function poll(env: NewsEnv): Promise<void> {
  const sql = connect(env);
  try {
    for (const sessionUid of await racesReady(sql)) {
      const id = await claimArticle(sql, sessionUid);
      if (id === null) continue;
      try {
        await env.RACE_ARTICLE.create({ id: `article-${id}`, params: { sessionUid } });
      } catch (e) {
        await markFailed(sql, sessionUid, e instanceof Error ? e.message : String(e));
      }
    }
  } finally {
    await sql.end();
  }
}

export default {
  async fetch(request, env) {
    return (await previewResponse(request, env)) ?? new Response("not found", { status: 404 });
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(poll(env));
  },
} satisfies ExportedHandler<NewsEnv>;
