import type { Analysis } from "./analysis";
import { isFinisher } from "./analysis";
import type { Dossier } from "./dossier";
import type { RaceData } from "./data/types";
import { gap } from "./format";

export interface Story {
  id: string;
  kind: string;
  score: number;
  headlineHint: string;
  factIds: string[];
  drivers: string[];
}

/** Base scores, highest first; tuned by reading output, so keep them in one table. */
export const WEIGHTS = {
  firstWin: 100,
  firstPodium: 90,
  leadChange: 85,
  closeFinish: 75,
  disaster: 72,
  win: 70,
  comeback: 66,
  winStreak: 64,
  collision: 60,
  penaltyMoved: 58,
  latePass: 56,
  leadChanges: 50,
  battle: 46,
  teammates: 40,
  strategy: 38,
  fastest: 30,
} as const;

export const TOP_STORIES = 8;

export function rankStories(data: RaceData, an: Analysis, dossier: Dossier): Story[] {
  const have = new Set(dossier.facts.map((f) => f.id));
  const slug = new Map(dossier.roster.map((r) => [r.userId, r.slug]));
  const name = (id: number) => data.drivers[id]?.name ?? String(id);
  const stories: Story[] = [];
  const add = (kind: string, score: number, hint: string, ids: string[], drivers: number[], suffix = "") => {
    stories.push({
      id: `${kind}${suffix}`,
      kind,
      score,
      headlineHint: hint,
      factIds: [...new Set(ids)].filter((id) => have.has(id)),
      drivers: drivers.map(name),
    });
  };
  const r = (id: number) => `r.${slug.get(id)}`;
  const m = (id: number, key: string) => `h.${slug.get(id)}.${key}`;

  const winner = data.result[0];
  const led = an.leaders.filter((l) => l.userId === winner.userId).reduce((n, l) => n + (l.to - l.from + 1), 0);
  const ledAll = data.lapPositions.length > 0 && led === data.lapPositions.length;

  add(
    "win",
    WEIGHTS.win + (ledAll ? 4 : 0),
    `${name(winner.userId)} wins from ${winner.grid === 1 ? "pole" : `P${winner.grid} on the grid`}${ledAll ? ", leading every lap" : ""}`,
    ["m.race", r(winner.userId), "l.leaders", "l.gap", "q.pole", "q.grid", "f.fl"],
    [winner.userId],
  );

  for (const ms of an.milestones) {
    const ids = [r(ms.userId), m(ms.userId, ms.key), `h.${slug.get(ms.userId)}`];
    const who = name(ms.userId);
    if (ms.key === "firstwin") add("firstWin", WEIGHTS.firstWin, `${who}: ${ms.text}`, ids, [ms.userId], `.${slug.get(ms.userId)}`);
    else if (ms.key === "firstpodium") add("firstPodium", WEIGHTS.firstPodium, `${who}: ${ms.text}`, ids, [ms.userId], `.${slug.get(ms.userId)}`);
    else if (ms.key === "winstreak" || ms.key === "winstreakended" || ms.key === "podiumstreak") add("streak", WEIGHTS.winStreak - (ms.key === "podiumstreak" ? 10 : 0), `${who}: ${ms.text}`, ids, [ms.userId], `.${slug.get(ms.userId)}`);
    else if (ms.key === "careerbest" || ms.key === "trackbest") add("milestone", 48, `${who}: ${ms.text}`, ids, [ms.userId], `.${ms.key}.${slug.get(ms.userId)}`);
  }

  if (have.has("s.lead") && /changed hands/.test(dossier.facts.find((f) => f.id === "s.lead")?.text ?? "")) {
    add("leadChange", WEIGHTS.leadChange, "The championship lead changes hands", ["s.lead", ...dossier.facts.filter((f) => f.id.startsWith("s.")).slice(1, 4).map((f) => f.id)], []);
  }

  // finishes decided by under a second
  const fin = data.result.filter(isFinisher);
  for (let i = 0; i + 1 < fin.length; i++) {
    const [a, b] = [fin[i], fin[i + 1]];
    if (a.totalTime === null || b.totalTime === null || a.numLaps !== b.numLaps) continue;
    const d = b.totalTime - a.totalTime;
    if (d > 0 && d < 1.0) {
      add("closeFinish", WEIGHTS.closeFinish - (a.position > 3 ? 20 : 0), `${name(a.userId)} holds off ${name(b.userId)} by ${gap(d)} for P${a.position}`, [r(a.userId), r(b.userId)], [a.userId, b.userId], `.p${a.position}`);
    }
  }

  for (const c of fin) {
    const gain = c.grid - c.position;
    if (gain >= 5) add("comeback", WEIGHTS.comeback + Math.min(gain, 10), `${name(c.userId)} charges from P${c.grid} to P${c.position}`, [r(c.userId), `d.${slug.get(c.userId)}`, "g.up"], [c.userId], `.${slug.get(c.userId)}`);
  }
  for (const c of data.result) {
    const lost = c.position - c.grid;
    if (c.grid <= 5 && (!isFinisher(c) || lost >= 5)) {
      const about = dossier.facts.filter((f) => (f.id.startsWith("i.ret.") && f.text.includes(name(c.userId))) || (f.id.startsWith("i.pen.") && f.userIds?.includes(c.userId)));
      const ids = [r(c.userId), `d.${slug.get(c.userId)}`, "q.grid", ...about.map((f) => f.id)];
      add("disaster", WEIGHTS.disaster, `${name(c.userId)}, on the grid in P${c.grid}, ${isFinisher(c) ? `falls to P${c.position}` : "fails to finish"}`, ids, [c.userId], `.${slug.get(c.userId)}`);
    }
  }

  const factsAbout = (prefix: string) => dossier.facts.filter((f) => f.id.startsWith(prefix));
  for (const f of factsAbout("i.col.").slice(0, 3)) {
    const ids = f.userIds ?? [];
    add("collision", WEIGHTS.collision, f.text, [f.id, ...ids.flatMap((u) => [r(u), `d.${slug.get(u)}`])], ids, `.${f.id}`);
  }
  for (const f of factsAbout("i.pen.")) {
    const u = f.userIds?.[0];
    if (u !== undefined) add("penaltyMoved", WEIGHTS.penaltyMoved, f.text, [f.id, r(u), `d.${slug.get(u)}`], [u], `.${f.id}`);
  }
  for (const f of factsAbout("i.late.").slice(0, 1)) add("latePass", WEIGHTS.latePass, f.text, [f.id], [], `.${f.id}`);

  if (an.leaders.length >= 3) {
    add("leadChanges", WEIGHTS.leadChanges, `The lead changes hands ${an.leaders.length - 1} times`, ["l.leaders"], an.leaders.map((l) => l.userId));
  }
  an.battles.forEach((b, i) => add("battle", WEIGHTS.battle + Math.min(b.laps, 10), `${name(b.a)} and ${name(b.b)} fight for ${b.laps} laps`, [`b.${i + 1}`], [b.a, b.b], `.${i + 1}`));
  for (const f of factsAbout("t.").slice(0, 2)) add("teammates", WEIGHTS.teammates, f.text, [f.id], [], `.${f.id}`);

  const outliers = data.result.filter((x) => isFinisher(x) && x.stintCompounds.length > 0 && x.stops !== an.topStopCount && x.position <= 8);
  if (outliers.length > 0 && an.topStopCount >= 0) {
    add("strategy", WEIGHTS.strategy, `${outliers.map((o) => name(o.userId)).join(" and ")} take a different number of stops to the field`, outliers.map((o) => r(o.userId)), outliers.map((o) => o.userId));
  }
  if (data.fastest) add("fastest", WEIGHTS.fastest, `${name(data.fastest.userId)} sets the fastest lap`, ["f.fl"], [data.fastest.userId]);

  const seen = new Set<string>();
  return stories
    .filter((s) => s.factIds.length > 0 && !seen.has(s.id) && seen.add(s.id))
    .sort((a, b) => b.score - a.score)
    .slice(0, TOP_STORIES);
}
