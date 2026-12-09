import type { Fact } from "./dossier";
import { BANNED, FATAL_MIN_WORDS, MAX_SUBHEADINGS, MAX_WORDS, MIN_WORDS } from "./style";

export interface Draft {
  headline: string;
  standfirst: string;
  body: string;
}

export interface Problem {
  kind: "format" | "number" | "citation" | "name" | "shape" | "banned";
  message: string;
  /** Index into `blocks(body)` for paragraph-scoped problems. */
  block?: number;
}

export interface CheckContext {
  facts: Fact[];
  roster: { userId: number; name: string }[];
}

const CITATION = /\[\[([^\]]+)\]\]/g;
const NUMBER = /\d+(?:[:.]\d+)*/g;

const ORDINALS: Record<string, string> = {
  third: "3", fourth: "4", fifth: "5", sixth: "6", seventh: "7", eighth: "8", ninth: "9", tenth: "10",
  eleventh: "11", twelfth: "12", thirteenth: "13", fourteenth: "14", fifteenth: "15", sixteenth: "16",
  seventeenth: "17", eighteenth: "18", nineteenth: "19", twentieth: "20",
};
const CARDINALS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17",
  eighteen: "18", nineteen: "19", twenty: "20",
};
// "first"/"second" are left out: they are as often a position in the prose as a number claim.
const ORDINAL_WORD = new RegExp(`\\b(${Object.keys(ORDINALS).join("|")})\\b`, "gi");
const CARDINAL_WORD = new RegExp(
  `\\b(${Object.keys(CARDINALS).join("|")})[\\s-]+(?:laps?|places?|positions?|points?|pts|stops?|pit stops?|seconds?|races?|wins?|podiums?|tenths?|drivers?|cars?|finishers?|collisions?|penalt\\w+|times?|of the|of \\d+)\\b`,
  "gi",
);

export function parseDraft(raw: string): Draft | null {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const field = (name: string) => new RegExp(`^[\\s*#]*${name}:[\\s*]*(.+)$`, "mi").exec(text)?.[1]?.replace(/\*+$/, "").trim();
  const headline = field("HEADLINE");
  const standfirst = field("STANDFIRST");
  let body = text.split(/^\s*---\s*$/m).slice(1).join("\n---\n").trim();
  if (!body && standfirst) {
    const at = text.search(/^[\s*#]*STANDFIRST:.*$/im);
    body = text.slice(at).split("\n").slice(1).join("\n").replace(/^\s*---\s*$/m, "").trim();
  }
  if (!headline || !standfirst || !body) return null;
  return { headline, standfirst, body };
}

export function citedIds(text: string): string[] {
  return [...text.matchAll(CITATION)].flatMap((m) => m[1].split(",").map((id) => id.trim()));
}

export function stripCitations(text: string): string {
  return text.replace(CITATION, "").replace(/[ \t]+([.,;:!?])/g, "$1").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/gm, "");
}

export function blocks(body: string): string[] {
  return body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
}

export const isHeading = (block: string) => /^#{1,6}\s/.test(block);

function maskNames(text: string, names: string[]): string {
  let out = text;
  for (const n of [...names].sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(escape(n), "gi"), "X");
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Digits plus ordinal and cardinal words ("fifth", "two places") mapped to digits. */
export function numbersIn(text: string): string[] {
  const out: string[] = [...(text.match(NUMBER) ?? [])];
  for (const m of text.matchAll(ORDINAL_WORD)) out.push(ORDINALS[m[1].toLowerCase()]);
  for (const m of text.matchAll(CARDINAL_WORD)) out.push(CARDINALS[m[1].toLowerCase()]);
  if (/\btwice\b/i.test(text)) out.push("2");
  return out;
}

/** Text up to each run of citations, with that run's ids; trailing uncited text joins the last run. */
export function citedSegments(block: string): { text: string; ids: string[] }[] {
  const out: { text: string; ids: string[] }[] = [];
  const re = /([\s\S]*?)((?:\[\[[^\]]+\]\]\s*)+)/g;
  let end = 0;
  for (const m of block.matchAll(re)) {
    out.push({ text: m[1], ids: citedIds(m[2]) });
    end = m.index! + m[0].length;
  }
  const rest = block.slice(end);
  if (rest.trim() && out.length > 0) out[out.length - 1].text += rest;
  return out;
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export function bodyWords(body: string): number {
  return wordCount(blocks(stripCitations(body)).filter((b) => !isHeading(b)).join(" "));
}

/** Short forms are the first word of a name, kept only when no other driver shares them. */
export function aliases(roster: CheckContext["roster"]): Map<number, string[]> {
  const first = (n: string) => n.split(/[_\s-]+/)[0];
  const counts = new Map<string, number>();
  for (const r of roster) counts.set(first(r.name).toLowerCase(), (counts.get(first(r.name).toLowerCase()) ?? 0) + 1);
  return new Map(
    roster.map((r) => {
      const f = first(r.name);
      const short = f.length >= 3 && f !== r.name && counts.get(f.toLowerCase()) === 1 && !/^player$/i.test(f);
      return [r.userId, short ? [r.name, f] : [r.name]];
    }),
  );
}

export function mentionedDrivers(text: string, roster: CheckContext["roster"]): number[] {
  const al = aliases(roster);
  return roster
    .filter((r) => (al.get(r.userId) ?? [r.name]).some((a) => new RegExp(`(?<![\\p{L}\\p{N}_])${escape(a)}(?![\\p{L}\\p{N}_])`, "iu").test(text)))
    .map((r) => r.userId);
}

export function checkDraft(draft: Draft, ctx: CheckContext): Problem[] {
  const problems: Problem[] = [];
  const names = ctx.roster.map((r) => r.name);
  const byId = new Map(ctx.facts.map((f) => [f.id, f.text]));
  const everyNumber = new Set(ctx.facts.flatMap((f) => numbersIn(f.text)));
  const add = (p: Problem) => problems.push(p);

  // headline and standfirst
  const headline = stripCitations(draft.headline);
  const standfirst = stripCitations(draft.standfirst);
  if (headline.length > 90) add({ kind: "shape", message: `The headline is ${headline.length} characters; the limit is 90.` });
  if (/[.]$/.test(headline)) add({ kind: "shape", message: "The headline ends with a full stop." });
  if (wordCount(standfirst) > 35) add({ kind: "shape", message: `The standfirst is ${wordCount(standfirst)} words; the limit is 35.` });
  if ((standfirst.match(/[.!?](?:\s|$)/g) ?? []).length > 1) add({ kind: "shape", message: "The standfirst must be a single sentence." });
  for (const [label, text] of [["headline", headline], ["standfirst", standfirst]] as const) {
    for (const n of numbersIn(maskNames(text, names))) {
      if (!everyNumber.has(n)) add({ kind: "number", message: `The ${label} uses "${n}", which no fact contains.` });
    }
  }

  // body
  const parts = blocks(draft.body);
  parts.forEach((block, i) => {
    const clean = stripCitations(block);
    const excerpt = clean.slice(0, 50);
    const ids = citedIds(block);
    for (const id of ids.filter((x) => !byId.has(x))) add({ kind: "citation", message: `Cites ${id}, which does not exist.`, block: i });
    const allowed = isHeading(block)
      ? everyNumber
      : new Set(ids.flatMap((id) => numbersIn(byId.get(id) ?? "")));
    if (!isHeading(block) && ids.length === 0) add({ kind: "citation", message: `The paragraph starting "${excerpt}" cites no fact.`, block: i });
    for (const n of new Set(numbersIn(maskNames(clean, names)))) {
      if (!allowed.has(n)) add({ kind: "number", message: `"${n}" in the paragraph starting "${excerpt}" is not in the facts it cites.`, block: i });
    }
    // Each sentence may only use numbers from the facts it cites or the sentence before it.
    if (!isHeading(block)) {
      const segs = citedSegments(block);
      segs.forEach((seg, k) => {
        const ok = new Set([...seg.ids, ...(segs[k - 1]?.ids ?? [])].flatMap((id) => numbersIn(byId.get(id) ?? "")));
        for (const n of new Set(numbersIn(maskNames(stripCitations(seg.text), names)))) {
          if (allowed.has(n) && !ok.has(n)) {
            const quote = stripCitations(seg.text).trim().slice(0, 60);
            add({ kind: "number", message: `"${n}" in the sentence "${quote}..." is not in the fact that sentence cites.`, block: i });
          }
        }
      });
    }
  });

  // names
  const full = stripCitations(`${draft.headline}\n${draft.standfirst}\n${draft.body}`);
  const mentioned = new Set(mentionedDrivers(full, ctx.roster));
  const missing = ctx.roster.filter((r) => !mentioned.has(r.userId)).map((r) => r.name);
  if (missing.length) add({ kind: "name", message: `These classified drivers are never mentioned: ${missing.join(", ")}.` });

  // shape
  const words = bodyWords(draft.body);
  if (words < MIN_WORDS || words > MAX_WORDS) add({ kind: "shape", message: `The article is ${words} words; it must be ${MIN_WORDS} to ${MAX_WORDS}.` });
  const headings = parts.filter(isHeading);
  if (headings.length > MAX_SUBHEADINGS) add({ kind: "shape", message: `There are ${headings.length} subheadings; the limit is ${MAX_SUBHEADINGS}.` });
  if (headings.some((h) => !/^##\s/.test(h))) add({ kind: "shape", message: 'Subheadings must start with "## " exactly.' });
  const markup: [RegExp, string][] = [
    [/^\s*\|.*\|/m, "a table"],
    [/^\s*(?:[-*•]|\d+[.)])\s+/m, "a list"],
    [/\]\(|https?:\/\/|www\./i, "a link"],
    [/<\/?[a-z][^>]*>/i, "HTML"],
    [/\p{Extended_Pictographic}/u, "an emoji"],
  ];
  for (const [re, label] of markup) if (re.test(stripCitations(draft.body))) add({ kind: "shape", message: `The article contains ${label}, which is not allowed.` });

  // banned phrasing
  const scan = maskNames(full, names);
  for (const b of BANNED) if (b.pattern.test(scan)) add({ kind: "banned", message: `Banned wording: ${b.label}.` });

  return dedupe(problems);
}

function dedupe(problems: Problem[]): Problem[] {
  const seen = new Set<string>();
  return problems.filter((p) => !seen.has(`${p.kind}|${p.message}`) && seen.add(`${p.kind}|${p.message}`));
}

export function leadIndex(body: string): number {
  return blocks(body).findIndex((b) => !isHeading(b));
}

/** Drops paragraphs that still fail the number check, never the lead; orphaned subheadings go too. */
export function dropFailingBlocks(body: string, problems: Problem[]): { body: string; dropped: number } {
  const bad = new Set(problems.filter((p) => p.kind === "number" && p.block !== undefined).map((p) => p.block as number));
  const parts = blocks(body);
  const lead = leadIndex(body);
  const kept = parts.filter((_, i) => i === lead || !bad.has(i));
  const tidy = kept.filter((b, i) => !(isHeading(b) && (i === kept.length - 1 || isHeading(kept[i + 1]))));
  return { body: tidy.join("\n\n"), dropped: parts.length - kept.length };
}

export const leadFailed = (problems: Problem[], body: string): boolean => {
  const lead = leadIndex(body);
  return problems.some((p) => p.kind === "number" && p.block === lead);
};

export { FATAL_MIN_WORDS };
