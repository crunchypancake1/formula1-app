import { checkDraft, parseDraft, stripCitations, type Draft } from "./checker";
import type { PressEnv } from "./env";
import { draftMessages, reviseMessages } from "./prompt";
import type { Fact } from "./types";

/** Workers AI text models answer either `{ response }` or an OpenAI-style `{ choices }`. */
export function textOf(result: unknown): string {
  const r = result as { response?: unknown; choices?: { message?: { content?: unknown } }[] } | null;
  const text = r?.response ?? r?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || text.trim() === "") throw new Error("The model returned no text");
  return text;
}

export async function askModel(env: PressEnv, messages: ReturnType<typeof draftMessages>): Promise<string> {
  const result = await env.AI.run(env.ARTICLE_MODEL, { messages, max_tokens: 4096 }, { gateway: { id: env.AI_GATEWAY_ID } });
  return textOf(result);
}

export interface Checked {
  raw: string;
  draft: Draft | null;
  problems: string[];
}

/** Parses and checks a model answer; an unparseable answer is a problem like any other. */
export function review(raw: string, facts: Fact[]): Checked {
  const draft = parseDraft(raw);
  if (!draft) {
    return { raw, draft: null, problems: ["The answer did not follow the format: HEADLINE:, STANDFIRST:, a line with ---, then the article."] };
  }
  return { raw, draft, problems: checkDraft(draft, facts) };
}

export function writeFirst(env: PressEnv, facts: Fact[]): Promise<string> {
  return askModel(env, draftMessages(facts));
}

export function writeRevision(env: PressEnv, facts: Fact[], previous: Checked): Promise<string> {
  return askModel(env, reviseMessages(facts, previous.raw, previous.problems));
}

/** The text that is stored and shown: citations removed. */
export function clean(draft: Draft): Draft {
  return {
    headline: stripCitations(draft.headline),
    standfirst: stripCitations(draft.standfirst),
    body: stripCitations(draft.body),
  };
}
