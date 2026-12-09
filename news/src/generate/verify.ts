import type { ChatMessage } from "./ai";
import { blocks, citedIds, isHeading, stripCitations } from "./checker";
import type { Fact } from "./dossier";

export interface Sentence {
  block: number;
  /** The sentence with its citations, as written. */
  raw: string;
  ids: string[];
}

export const VERDICT_SCHEMA = {
  type: "object",
  properties: { unsupported: { type: "array", items: { type: "object", properties: { n: { type: "integer" }, why: { type: "string" } }, required: ["n", "why"] } } },
  required: ["unsupported"],
};

const SENTENCE = /[\s\S]*?[.!?](?=\s|\[\[|$)\s*(?:\[\[[^\]]+\]\]\s*)*|[\s\S]+$/g;

/** Sentences of every body paragraph; headings are skipped. */
export function sentencesOf(body: string): Sentence[] {
  const out: Sentence[] = [];
  blocks(body).forEach((block, i) => {
    if (isHeading(block)) return;
    for (const m of block.matchAll(SENTENCE)) {
      const raw = m[0].trim();
      if (raw) out.push({ block: i, raw, ids: citedIds(raw) });
    }
  });
  return out;
}

const BRIEF = `You check a sports report sentence by sentence against the facts each sentence cites. For every numbered sentence decide whether it states anything the cited facts do not support.

Unsupported means the sentence asserts an event, a cause, a reason, a motive, a feeling, a comparison between drivers, a ranking, a count or a detail that no cited fact states or directly implies. Examples: saying a stop happened "because of" contact; calling a driver "the busiest overtaker" when the facts give three counts and another driver has more; inventing what a driver did next.

Supported, even if colourful: plain restatement of a fact; a fair characterisation of stated numbers ("a controlled win" for a +20s gap, "a long afternoon" for 15 collisions with one rival); arithmetic the reader can check from the cited numbers in the sentence.

Answer with a single JSON object: {"unsupported": [{"n": <sentence number>, "why": "<five words>"}]}. Use an empty list when every sentence is supported.`;

export function verifyMessages(sentences: Sentence[], facts: Fact[]): ChatMessage[] {
  const byId = new Map(facts.map((f) => [f.id, f.text]));
  const lines = sentences.map((s, n) => {
    const cited = s.ids.map((id) => `  [${id}] ${byId.get(id) ?? "(no such fact)"}`).join("\n");
    return `#${n + 1}: ${stripCitations(s.raw)}\n${cited || "  (cites nothing)"}`;
  });
  return [
    { role: "system", content: BRIEF },
    { role: "user", content: `${lines.join("\n\n")}\n\nCheck every sentence.` },
  ];
}

export function parseVerdict(text: string, count: number): { n: number; why: string }[] {
  try {
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { unsupported?: { n?: unknown; why?: unknown }[] };
    return (json.unsupported ?? [])
      .map((u) => ({ n: Number(u.n), why: String(u.why ?? "") }))
      .filter((u) => Number.isInteger(u.n) && u.n >= 1 && u.n <= count);
  } catch {
    return [];
  }
}

/** Removes the flagged sentences (1-based numbers) and any paragraph left empty. */
export function removeSentences(body: string, sentences: Sentence[], flagged: number[]): string {
  const drop = new Set(flagged.map((n) => sentences[n - 1]?.raw).filter(Boolean));
  const out = blocks(body)
    .map((block) => {
      if (isHeading(block)) return block;
      const kept = [...block.matchAll(SENTENCE)].map((m) => m[0].trim()).filter((s) => s && !drop.has(s));
      return kept.join(" ");
    })
    .filter(Boolean);
  return out.filter((b, i) => !(isHeading(b) && (i === out.length - 1 || isHeading(out[i + 1])))).join("\n\n");
}
