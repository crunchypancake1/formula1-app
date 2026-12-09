import type { Env } from "@f1/db";

export interface NewsEnv extends Env {
  AI: Ai;
  RACE_ARTICLE: Workflow<{ sessionUid: string }>;
  AI_GATEWAY_ID: string;
  PLANNER_MODEL: string;
  WRITER_MODEL: string;
}
