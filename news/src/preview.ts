import type { WorkflowStep } from "cloudflare:workers";
import { connect } from "@f1/db";
import type { NewsEnv } from "./env";
import { preview } from "./generate/preview";

/** Runs `step.do` inline; the preview route has no Workflow instance. */
const inlineStep = {
  do: (_name: string, a: unknown, b?: unknown) => (typeof a === "function" ? a : (b as () => unknown))(),
} as unknown as WorkflowStep;

/**
 * `GET /preview/:sessionUid[?planner=<model>&writer=<model>]` runs the generator without saving.
 * The Worker has no route, so this is reachable only under `wrangler dev`.
 */
export async function previewResponse(request: Request, env: NewsEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const match = /^\/preview\/([^/]+)$/.exec(url.pathname);
  if (!match) return null;

  const overridden: NewsEnv = {
    ...env,
    AI: env.AI,
    PLANNER_MODEL: url.searchParams.get("planner") ?? env.PLANNER_MODEL,
    WRITER_MODEL: url.searchParams.get("writer") ?? env.WRITER_MODEL,
  };
  try {
    const body = await preview({
      env: overridden,
      step: inlineStep,
      connect: () => connect(env),
      sessionUid: match[1],
    });
    return Response.json(body);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
