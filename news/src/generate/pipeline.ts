import type { GeneratedArticle, GenerateInput } from "../contract";
import { addUsage, callModel, emptyUsage, type Usage } from "./ai";
import { analyse } from "./analysis";
import { checkDraft, dropFailingBlocks, FATAL_MIN_WORDS, bodyWords, leadFailed, mentionedDrivers, parseDraft, stripCitations, wordCount, type Draft, type Problem } from "./checker";
import { loadData } from "./data";
import { buildDossier, type Dossier } from "./dossier";
import { fallbackPlan, parsePlan, PLAN_SCHEMA, planMessages, validatePlan, type Plan } from "./plan";
import { rankStories, type Story } from "./stories";
import { parseVerdict, removeSentences, sentencesOf, VERDICT_SCHEMA, verifyMessages } from "./verify";
import { reviseMessages, factsForPlan, writeMessages } from "./write";

const STEP = { retries: { limit: 2, delay: "15 seconds", backoff: "exponential" }, timeout: "5 minutes" } as const;

export interface Trace {
  dossier: { lines: string[]; chars: number; facts: number };
  stories: Story[];
  plan: Plan;
  planRaw: string;
  draftRaw: string;
  problems: string[];
  revisedRaw: string | null;
  problemsAfterRevision: string[] | null;
  droppedParagraphs: number;
  unsupported: string[];
  article: GeneratedArticle | null;
  error: string | null;
  usage: Usage;
}

const messages = (problems: Problem[]) => problems.map((p) => p.message);

/** Headline and standfirst that satisfy the contract, falling back to the plan's. */
export function tidyHeadline(headline: string, fallback: string): string {
  const ok = (h: string) => h.length > 0 && h.length <= 90;
  const strip = (h: string) => h.replace(/[.\s]+$/, "").trim();
  const h = strip(headline);
  if (ok(h)) return h;
  const f = strip(fallback);
  if (ok(f)) return f;
  return strip(h.slice(0, 90).replace(/\s+\S*$/, ""));
}

export function tidyStandfirst(standfirst: string, fallback: string): string {
  const one = (s: string) => wordCount(s) <= 35 && (s.match(/[.!?](?:\s|$)/g) ?? []).length <= 1;
  if (one(standfirst)) return standfirst;
  if (fallback && one(fallback)) return fallback;
  const firstSentence = standfirst.split(/(?<=[.!?])\s+/)[0] ?? standfirst;
  return firstSentence.split(/\s+/).slice(0, 35).join(" ").replace(/[,;:]$/, "");
}

export async function runPipeline({ env, step, connect, sessionUid }: GenerateInput): Promise<Trace> {
  let usage = emptyUsage();

  const built = await step.do("dossier", STEP, async () => {
    const sql = connect();
    try {
      const data = await loadData(sql, sessionUid);
      const an = analyse(data);
      const dossier = buildDossier(data, an);
      return { dossier, stories: rankStories(data, an, dossier) };
    } finally {
      await sql.end();
    }
  });
  const dossier: Dossier = built.dossier;
  const stories: Story[] = built.stories;
  console.log(`dossier ${sessionUid}: ${dossier.chars} chars, ${dossier.facts.length} facts`);

  const ids = new Set(dossier.facts.map((f) => f.id));
  const planned = await step.do("plan", STEP, async () => {
    const r = await callModel(env, {
      model: env.PLANNER_MODEL,
      messages: planMessages(dossier, stories),
      maxTokens: 3000,
      effort: "low",
      jsonSchema: PLAN_SCHEMA,
    });
    return { text: r.text, usage: r.usage };
  });
  usage = addUsage(usage, planned.usage);
  const plan = validatePlan(parsePlan(planned.text) ?? fallbackPlan(stories), ids, dossier.roster);

  const facts = factsForPlan(plan, dossier);
  const ctx = { facts: dossier.facts, roster: dossier.roster.map((r) => ({ userId: r.userId, name: r.name })) };
  const base: Trace = {
    dossier: { lines: dossier.lines, chars: dossier.chars, facts: dossier.facts.length },
    stories,
    plan,
    planRaw: planned.text,
    draftRaw: "",
    problems: [],
    revisedRaw: null,
    problemsAfterRevision: null,
    droppedParagraphs: 0,
    unsupported: [],
    article: null,
    error: null,
    usage,
  };

  const written = await step.do("write", STEP, async () => {
    const r = await callModel(env, { model: env.WRITER_MODEL, messages: writeMessages(plan, facts, dossier), maxTokens: 6000, effort: "low" });
    return { text: r.text, usage: r.usage };
  });
  usage = addUsage(usage, written.usage);
  base.draftRaw = written.text;

  let draft = parseDraft(written.text);
  let problems: Problem[] = draft ? checkDraft(draft, ctx) : [{ kind: "format", message: "The answer did not follow the format: HEADLINE:, STANDFIRST:, a line with ---, then the article." }];
  base.problems = messages(problems);

  const verify = async (label: string, body: string) => {
    const sentences = sentencesOf(body);
    const verdict = await step.do(label, STEP, async () => {
      const r = await callModel(env, { model: env.PLANNER_MODEL, messages: verifyMessages(sentences, dossier.facts), maxTokens: 2500, effort: "low", jsonSchema: VERDICT_SCHEMA });
      return { text: r.text, usage: r.usage };
    });
    usage = addUsage(usage, verdict.usage);
    const flagged = parseVerdict(verdict.text, sentences.length);
    return { sentences, flagged };
  };
  if (draft) {
    const v = await verify("verify", draft.body);
    problems = [...problems, ...v.flagged.map((u) => ({ kind: "banned" as const, message: `The sentence "${stripCitations(v.sentences[u.n - 1].raw).slice(0, 80)}..." states something its cited facts do not support (${u.why}). Remove it or restate only what the facts say.` }))];
    base.problems = messages(problems);
  }

  if (problems.length > 0) {
    const revised = await step.do("revise", STEP, async () => {
      const r = await callModel(env, {
        model: env.WRITER_MODEL,
        messages: reviseMessages(plan, facts, dossier, written.text, messages(problems)),
        maxTokens: 6000,
        effort: "low",
      });
      return { text: r.text, usage: r.usage };
    });
    usage = addUsage(usage, revised.usage);
    base.revisedRaw = revised.text;
    const second = parseDraft(revised.text);
    if (second) {
      draft = second;
      problems = checkDraft(second, ctx);
    }
    base.problemsAfterRevision = messages(problems);
  }
  if (draft && base.revisedRaw !== null) {
    const v = await verify("verify-final", draft.body);
    if (v.flagged.length) {
      base.unsupported = v.flagged.map((u) => `${stripCitations(v.sentences[u.n - 1].raw)} (${u.why})`);
      draft = { ...draft, body: removeSentences(draft.body, v.sentences, v.flagged.map((u) => u.n)) };
    }
  }
  base.usage = usage;

  if (!draft) return { ...base, error: "The model never produced a parseable article" };
  return finish(base, draft, problems, plan, ctx, env);
}

function finish(
  base: Trace,
  draft: Draft,
  problems: Problem[],
  plan: Plan,
  ctx: { facts: Dossier["facts"]; roster: { userId: number; name: string }[] },
  env: GenerateInput["env"],
): Trace {
  if (leadFailed(problems, draft.body)) {
    return { ...base, error: `The lead paragraph still contains numbers its citations do not support: ${messages(problems.filter((p) => p.kind === "number")).slice(0, 3).join(" | ")}` };
  }
  const { body: kept, dropped } = dropFailingBlocks(draft.body, problems);
  const body = stripCitations(kept);
  const words = bodyWords(body);
  if (words < FATAL_MIN_WORDS) return { ...base, droppedParagraphs: dropped, error: `The article is only ${words} words after checks` };

  const headline = tidyHeadline(stripCitations(draft.headline), plan.headline);
  const standfirst = tidyStandfirst(stripCitations(draft.standfirst), plan.standfirst);
  const text = `${headline}\n${standfirst}\n${body}`;
  const mentioned = mentionedDrivers(text, ctx.roster);
  const model = env.PLANNER_MODEL === env.WRITER_MODEL ? env.WRITER_MODEL : `${env.PLANNER_MODEL} + ${env.WRITER_MODEL}`;
  return {
    ...base,
    droppedParagraphs: dropped,
    article: { headline, standfirst, bodyMarkdown: body, driversMentioned: mentioned, model, usage: base.usage },
  };
}
