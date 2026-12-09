import type { ChatMessage } from "./ai";
import type { Dossier, Fact } from "./dossier";
import type { Plan } from "./plan";
import { EXEMPLAR, MAX_WORDS, MIN_WORDS, STYLE_GUIDE } from "./style";

/** The facts the writer sees: everything the plan cites plus the race basics. */
export function factsForPlan(plan: Plan, dossier: Dossier): Fact[] {
  const wanted = new Set(plan.sections.flatMap((s) => s.factIds));
  const featured = new Set(dossier.roster.filter((r) => wanted.has(`r.${r.slug}`)).map((r) => r.userId));
  const about = (f: Fact) => f.userIds?.some((u) => featured.has(u)) ?? false;
  return dossier.facts.filter((f) => f.id.startsWith("m.") || wanted.has(f.id) || about(f));
}

function system(): string {
  return `${STYLE_GUIDE}\n\n${EXEMPLAR}`;
}

function brief(plan: Plan, facts: Fact[], dossier: Dossier): string {
  const roster = dossier.roster
    .map((r) => `${r.name}${r.anonymous ? " (anonymous)" : ""}, ${r.team}, #${r.number}`)
    .join("\n");
  const outline = plan.sections
    .map((s, i) => `${i + 1}. ${s.heading ? `"## ${s.heading}" ` : "(no heading) "}${s.purpose} (facts: ${s.factIds.join(", ")})`)
    .join("\n");
  return `Angle: ${plan.angle}
Suggested headline: ${plan.headline}
Suggested standfirst: ${plan.standfirst}

Outline (section 1 is the lead paragraph):
${outline}

Every classified driver, who must each be named at least once:
${roster}

Facts you may use:
${facts.map((f) => `[${f.id}] ${f.text}`).join("\n")}

Write the report now, ${MIN_WORDS} to ${MAX_WORDS} words, in the exact output format.`;
}

export function writeMessages(plan: Plan, facts: Fact[], dossier: Dossier): ChatMessage[] {
  return [
    { role: "system", content: system() },
    { role: "user", content: brief(plan, facts, dossier) },
  ];
}

export function reviseMessages(plan: Plan, facts: Fact[], dossier: Dossier, previous: string, problems: string[]): ChatMessage[] {
  return [
    ...writeMessages(plan, facts, dossier),
    { role: "assistant", content: previous },
    {
      role: "user",
      content: `A check of the report found these problems:\n${problems.map((p) => `- ${p}`).join("\n")}\n\nRewrite the whole report in the same format, fixing every problem. Keep what was fine. Cite facts and copy numbers exactly as before.`,
    },
  ];
}
