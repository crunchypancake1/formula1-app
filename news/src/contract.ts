import type { WorkflowStep } from "cloudflare:workers";
import type { Sql } from "@f1/db";
import type { NewsEnv } from "./env";

export interface GenerateInput {
  env: NewsEnv;
  /** B may wrap each LLM call in its own step.do so it retries on its own. */
  step: WorkflowStep;
  /** Opens a fresh Hyperdrive connection; the caller of each step closes it. */
  connect: () => Sql;
  sessionUid: string;
}

export interface GeneratedArticle {
  headline: string;        // ≤ 90 chars, no trailing full stop
  standfirst: string;      // one sentence, ≤ 35 words
  bodyMarkdown: string;    // the §2 markdown subset, citations already stripped
  driversMentioned: number[]; // identity.users ids named in the article
  model: string;
  usage: { calls: number; inputTokens: number; outputTokens: number };
}

/** Throws if no publishable article could be produced; the Workflow marks the row failed. */
export type Generate = (input: GenerateInput) => Promise<GeneratedArticle>;
