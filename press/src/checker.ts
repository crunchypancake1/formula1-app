import type { Fact } from "./types";

/**
 * The article may only use numbers that appear in the facts it cites. This is
 * deliberately mechanical: the model writes, code verifies, and anything that
 * fails goes back for a rewrite (or to review) instead of being published.
 */

const CITATION = /\[\[([^\]]+)\]\]/g;
const NUMBER = /\d+(?:[:.]\d+)*/g;

export interface Draft {
  headline: string;
  standfirst: string;
  body: string;
}

export function parseDraft(text: string): Draft | null {
  const headline = /^\s*HEADLINE:\s*(.+)$/m.exec(text)?.[1]?.trim();
  const standfirst = /^\s*STANDFIRST:\s*(.+)$/m.exec(text)?.[1]?.trim();
  const body = text.split(/^\s*---\s*$/m).slice(1).join("\n---\n").trim();
  if (!headline || !standfirst || !body) return null;
  return { headline, standfirst, body };
}

function numbersIn(text: string): string[] {
  return text.match(NUMBER) ?? [];
}

function citedIds(text: string): string[] {
  return [...text.matchAll(CITATION)].flatMap((m) => m[1].split(",").map((id) => id.trim()));
}

export function stripCitations(text: string): string {
  return text.replace(CITATION, "").replace(/[ \t]+([.,;:!?])/g, "$1").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/gm, "");
}

export function checkDraft(draft: Draft, facts: Fact[]): string[] {
  const byId = new Map(facts.map((f) => [f.id, f.text]));
  const problems: string[] = [];

  const everyNumber = new Set(facts.flatMap((f) => numbersIn(f.text)));
  for (const [name, text] of [["Headline", draft.headline], ["Standfirst", draft.standfirst]] as const) {
    for (const n of numbersIn(stripCitations(text))) {
      if (!everyNumber.has(n)) problems.push(`${name} uses "${n}", which is not in the facts.`);
    }
  }

  const paragraphs = draft.body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  for (const paragraph of paragraphs) {
    const ids = citedIds(paragraph);
    const unknown = ids.filter((id) => !byId.has(id));
    for (const id of unknown) problems.push(`Cites ${id}, which does not exist.`);

    const allowed = new Set(ids.flatMap((id) => numbersIn(byId.get(id) ?? "")));
    const clean = stripCitations(paragraph);
    const excerpt = clean.slice(0, 60);
    for (const n of numbersIn(clean)) {
      if (!allowed.has(n)) problems.push(`"${n}" in the paragraph starting "${excerpt}" is not in the facts it cites.`);
    }
  }
  return [...new Set(problems)];
}
