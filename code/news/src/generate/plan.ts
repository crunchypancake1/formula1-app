import type { ChatMessage } from "./ai";
import type { Dossier, RosterEntry } from "./dossier";
import type { Story } from "./stories";

export interface PlanSection {
  heading: string | null;
  purpose: string;
  factIds: string[];
}

export interface Plan {
  angle: string;
  headline: string;
  standfirst: string;
  sections: PlanSection[];
}

export const PLAN_SCHEMA = {
  type: "object",
  properties: {
    angle: { type: "string" },
    headline: { type: "string" },
    standfirst: { type: "string" },
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          heading: { type: ["string", "null"] },
          purpose: { type: "string" },
          factIds: { type: "array", items: { type: "string" } },
        },
        required: ["heading", "purpose", "factIds"],
      },
    },
  },
  required: ["angle", "headline", "standfirst", "sections"],
};

const BRIEF = `You are the editor of a sim-racing league's news desk. Plan a race report from the fact list and the ranked storylines below.

- Lead with the strongest story, which is not always the winner. The first section is the lead paragraph: it names the winner and how they won, then the biggest other story, so its fact ids include the winner's own line.
- Plan 4 to 6 body sections after the lead, in reading order, then a final "Around the field" roundup that covers every classified driver not named in an earlier section.
- Each section lists the fact ids its paragraph will draw on. Use only ids that appear in the fact list. A driver's own line is "r.<name>".
- A featured driver's section lists their "r.<name>" and "d.<name>" ids (race summary: positions, overtakes, contact, penalties) plus any "i.col", "i.pen" and "b" ids about them. Collisions and penalties explain results, so put them next to the driver they affected.
- At most 4 sections carry a heading; the others use null. Headings state what happened.
- Write every position and count as digits (P9, 11 places), never as words, and call no one a rookie, veteran or underdog unless a fact says so.
- The headline carries the story and is under 90 characters with no full stop. The standfirst is one sentence of under 35 words.
- Do not invent anything. You are choosing and ordering facts, not writing the article.

Answer with a single JSON object: {"angle": string, "headline": string, "standfirst": string, "sections": [{"heading": string|null, "purpose": string, "factIds": string[]}]}`;

export function planMessages(dossier: Dossier, stories: Story[]): ChatMessage[] {
  const ranked = stories
    .map((s, i) => `${i + 1}. [${s.kind}] ${s.headlineHint} (facts: ${s.factIds.join(", ")})`)
    .join("\n");
  return [
    { role: "system", content: BRIEF },
    { role: "user", content: `Facts:\n${dossier.lines.join("\n")}\n\nRanked storylines:\n${ranked}\n\nPlan the report.` },
  ];
}

/** Pulls the JSON object out of a model answer that may carry fences or a preamble. */
export function parsePlan(text: string): Plan | null {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const raw = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    const sections = Array.isArray(raw.sections) ? raw.sections : [];
    return {
      angle: String(raw.angle ?? ""),
      headline: String(raw.headline ?? ""),
      standfirst: String(raw.standfirst ?? ""),
      sections: sections.map((s: Record<string, unknown>) => ({
        heading: typeof s?.heading === "string" && s.heading.trim() ? s.heading.trim() : null,
        purpose: String(s?.purpose ?? ""),
        factIds: Array.isArray(s?.factIds) ? s.factIds.map(String) : [],
      })),
    };
  } catch {
    return null;
  }
}

const ROUNDUP = /around the field|round-?up|rest of the field|further back|midfield/i;

/** Drops unknown fact ids and guarantees a final roundup naming every uncovered driver. */
export function validatePlan(plan: Plan, factIds: Set<string>, roster: RosterEntry[]): Plan {
  const sections = plan.sections
    .map((s) => ({ ...s, factIds: [...new Set(s.factIds.map((id) => id.replace(/^\[+|\]+$/g, "").trim()))].filter((id) => factIds.has(id)) }))
    .filter((s) => s.factIds.length > 0);

  const winner = roster[0] && `r.${roster[0].slug}`;
  if (winner && factIds.has(winner) && !sections[0]?.factIds.includes(winner)) {
    const lead = [winner, "q.pole", "l.leaders", "l.gap", "f.fl"].filter((id) => factIds.has(id));
    sections.unshift({ heading: null, purpose: "Lead: name the winner and how they won, then the biggest other story", factIds: lead });
  }

  const covered = new Set(sections.flatMap((s) => s.factIds));
  const missing = roster.map((r) => `r.${r.slug}`).filter((id) => factIds.has(id) && !covered.has(id));

  const last = sections[sections.length - 1];
  if (last && ROUNDUP.test(`${last.heading ?? ""} ${last.purpose}`)) {
    last.factIds = [...new Set([...last.factIds, ...missing])];
  } else if (missing.length > 0 || sections.length > 0) {
    sections.push({
      heading: "Around the field",
      purpose: "Cover every classified driver not named above in a clause or a sentence each.",
      factIds: missing.length ? missing : roster.map((r) => `r.${r.slug}`).filter((id) => factIds.has(id)),
    });
  }
  return { ...plan, sections };
}

/** A plan from the ranked stories, used when the planner's answer cannot be read. */
export function fallbackPlan(stories: Story[]): Plan {
  const top = stories.slice(0, 5);
  return {
    angle: top[0]?.headlineHint ?? "The race result",
    headline: top[0]?.headlineHint ?? "Race report",
    standfirst: top[1]?.headlineHint ?? "A report on the race.",
    sections: top.map((s) => ({
      heading: null,
      purpose: s.headlineHint,
      factIds: s.factIds,
    })),
  };
}
