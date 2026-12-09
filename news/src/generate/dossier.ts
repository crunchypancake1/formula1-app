import type { Analysis } from "./analysis";
import { isFinisher } from "./analysis";
import type { Driver, RaceData, ResultRow } from "./data/types";
import { gap, lapTime, plural, pos, raceTime, signedPlaces, slugOf, tyre, words } from "./format";

export interface Fact {
  id: string;
  text: string;
  /** Drivers the fact is about, when it is an incident. */
  userIds?: number[];
}

export interface RosterEntry {
  userId: number;
  name: string;
  team: string;
  number: number;
  anonymous: boolean;
  slug: string;
}

export interface Dossier {
  facts: Fact[];
  roster: RosterEntry[];
  /** Lines as the model reads them: `[id] text`. */
  lines: string[];
  chars: number;
}

const SEVERITY = ["low", "medium", "high"];

/** Short ids: the first word of the name when unique, else the whole name, else with the user id. */
export function buildSlugs(drivers: Driver[]): Record<number, string> {
  const first = (d: Driver) => slugOf(d.name.split(/[_\s-]+/)[0] ?? d.name) || String(d.userId);
  const firstCounts = new Map<string, number>();
  for (const d of drivers) firstCounts.set(first(d), (firstCounts.get(first(d)) ?? 0) + 1);
  const out: Record<number, string> = {};
  const used = new Set<string>();
  for (const d of drivers) {
    let s = (firstCounts.get(first(d)) ?? 0) === 1 ? first(d) : slugOf(d.name) || String(d.userId);
    if (used.has(s)) s = `${s}${d.userId}`;
    used.add(s);
    out[d.userId] = s;
  }
  return out;
}

export function rosterOf(data: RaceData): RosterEntry[] {
  const drivers = data.result.map((r) => data.drivers[r.userId]).filter((d): d is Driver => Boolean(d));
  const slugs = buildSlugs(drivers);
  return drivers.map((d) => ({
    userId: d.userId,
    name: d.name,
    team: d.team,
    number: d.raceNumber,
    anonymous: d.anonymous,
    slug: slugs[d.userId],
  }));
}

function resultLine(r: ResultRow, d: Driver, winner: ResultRow): string {
  const parts: string[] = [`${d.name}${d.anonymous ? " (anonymous)" : ""} (${d.team})`];
  parts.push(`${pos(r.position)} from ${pos(r.grid)} on the grid`);
  if (isFinisher(r)) {
    const delta = r.grid - r.position;
    if (delta !== 0) parts.push(signedPlaces(delta));
    parts.push(plural(r.numLaps, "lap"));
    if (r.position === 1) {
      parts.push("winner");
      if (r.totalTime !== null) parts.push(`race time ${raceTime(r.totalTime)}`);
    } else if (r.numLaps < winner.numLaps) {
      parts.push(`${plural(winner.numLaps - r.numLaps, "lap")} down`);
    } else if (r.totalTime !== null && winner.totalTime !== null) {
      parts.push(`${gap(r.totalTime - winner.totalTime)} behind the winner`);
    }
  } else {
    parts.push(`${words(r.status)} after ${plural(r.numLaps, "lap")}`);
    if (r.reason && r.reason !== "INVALID" && r.reason !== "FINISHED") parts.push(`reason: ${words(r.reason)}`);
  }
  if (r.bestLapMs !== null) parts.push(`best lap ${lapTime(r.bestLapMs)}`);
  if (r.stintCompounds.length > 0) {
    const tyres = r.stintCompounds.map(tyre).join(" to ");
    const stopLaps = r.stintEnds.slice(0, -1).filter((l) => l > 0);
    const stops = r.stintCompounds.length - 1;
    parts.push(
      stops === 0 ? `no stop (${tyres})` : `${plural(stops, "stop")} (${tyres}${stopLaps.length ? `, ${stopLaps.length === 1 ? "lap" : "laps"} ${stopLaps.join(", ")}` : ""})`,
    );
  }
  if (r.penaltySec > 0) parts.push(`${r.penaltySec}s of penalties`);
  if (r.points !== null) parts.push(`${r.points} pts`);
  return parts.join(" · ");
}

export function buildDossier(data: RaceData, an: Analysis): Dossier {
  const roster = rosterOf(data);
  const slug = (id: number) => roster.find((r) => r.userId === id)?.slug ?? String(id);
  const name = (id: number) => data.drivers[id]?.name ?? `driver ${id}`;
  const facts: Fact[] = [];
  const add = (id: string, text: string, userIds?: number[]) => facts.push(userIds ? { id, text, userIds } : { id, text });
  const { meta } = data;
  const winner = data.result[0];
  const finishers = data.result.filter(isFinisher).length;

  // meta
  add("m.race", `${meta.track} (${meta.country}), ${meta.startedAt.slice(0, 10)}, ${plural(meta.totalLaps, "lap")}, ${plural(data.result.length, "classified driver")}, ${finishers} finished`);
  if (meta.startWeather) {
    const end = meta.endWeather && meta.endWeather !== meta.startWeather ? `, ${words(meta.endWeather)} at the end` : "";
    add("m.weather", `Weather: ${words(meta.startWeather)} at the start${end}${meta.rained ? "; it rained during the race" : ""}`);
  }
  const sc = meta.safetyCarEvents.map((e) => `${e.kind}${e.lap ? ` on lap ${e.lap}` : ""}`);
  if (sc.length || meta.redFlags) {
    add("m.sc", `${sc.length ? `Deployed: ${sc.join(", ")}` : "No safety cars"}${meta.redFlags ? `; ${plural(meta.redFlags, "red flag")}` : ""}`);
  } else if (meta.safetyCars + meta.virtualSafetyCars === 0) {
    add("m.sc", "No safety cars, virtual safety cars or red flags");
  }
  if (meta.source === "derived") {
    add("m.source", "These results were rebuilt from the last recorded positions, not the game's final classification. Gaps and game points are unavailable and positions are provisional.");
  }

  // qualifying
  if (data.quali && data.quali.rows[0]?.bestLapMs) {
    const [p1, p2, p3] = data.quali.rows;
    const base = p1.bestLapMs as number;
    const behind = (r?: { userId: number; position: number; bestLapMs: number | null }) =>
      r?.bestLapMs ? `, ${gap((r.bestLapMs - base) / 1000)} ahead of ${name(r.userId)} in ${pos(r.position)}` : "";
    add("q.pole", `${words(data.quali.sessionType)}: pole ${name(p1.userId)} ${lapTime(base)}${behind(p2)}${p3 ? `; ${name(p3.userId)} ${pos(3)} ${gap(((p3.bestLapMs ?? base) - base) / 1000)} off pole` : ""}`);
  }
  add("q.grid", `Starting grid: ${[...data.result].sort((a, b) => a.grid - b.grid).slice(0, 6).map((r) => `${pos(r.grid)} ${name(r.userId)}`).join(", ")}`);
  const swing = data.result.filter(isFinisher).map((r) => ({ r, d: r.grid - r.position }));
  const up = swing.reduce<(typeof swing)[number] | null>((m, s) => (s.d > (m?.d ?? 0) ? s : m), null);
  const down = swing.reduce<(typeof swing)[number] | null>((m, s) => (s.d < (m?.d ?? 0) ? s : m), null);
  if (up) add("g.up", `Biggest climb: ${name(up.r.userId)} from ${pos(up.r.grid)} to ${pos(up.r.position)} (${signedPlaces(up.d)})`);
  if (down) add("g.down", `Biggest drop among finishers: ${name(down.r.userId)} from ${pos(down.r.grid)} to ${pos(down.r.position)} (${signedPlaces(down.d)})`);

  if (data.sprint?.length) {
    const sp = data.sprint;
    const climbers = [...sp].filter((s) => s.status === "FINISHED" && s.grid - s.position >= 3).sort((a, b) => b.grid - b.position - (a.grid - a.position)).slice(0, 2);
    add("s.sprint", `Sprint: won by ${name(sp[0].userId)} from ${pos(sp[0].grid)}; ${sp.slice(1, 3).map((s) => `${pos(s.position)} ${name(s.userId)}`).join(", ")}${climbers.length ? `; climbers: ${climbers.map((c) => `${name(c.userId)} ${pos(c.grid)} to ${pos(c.position)}`).join(", ")}` : ""}`);
  }

  // result
  for (const r of data.result) {
    const d = data.drivers[r.userId];
    if (d) add(`r.${slug(r.userId)}`, resultLine(r, d, winner));
  }
  if (data.fastest) {
    add("f.fl", `Fastest lap: ${name(data.fastest.userId)} ${lapTime(data.fastest.lapMs)}${data.fastest.lap ? ` on lap ${data.fastest.lap}` : ""}`);
  }

  // laps
  if (an.leaders.length) {
    add("l.leaders", `Led the race: ${an.leaders.map((l) => `${name(l.userId)} ${l.from === l.to ? `lap ${l.from}` : `laps ${l.from} to ${l.to}`}`).join("; ")}`);
  }
  if (an.lap1.length) {
    add("l.lap1", `Lap 1 movers: ${an.lap1.map((m) => `${name(m.userId)} ${pos(m.from)} to ${pos(m.to)}`).join("; ")}`);
  }
  if (an.winnerGapAt.length) {
    add("l.gap", `Gap from P1 to P2 at the line: ${an.winnerGapAt.map((g) => `lap ${g.lap} ${gap(g.gap)}`).join("; ")}`);
  }
  an.battles.forEach((b, i) => {
    add(`b.${i + 1}`, `${name(b.a)} and ${name(b.b)} ran within 1.0s for ${plural(b.laps, "lap")} (laps ${b.startLap} to ${b.endLap}), closest ${gap(b.closest)}; ${name(b.aheadAtEnd)} was ahead at the end${b.swapped ? " after they swapped places" : ""}`);
  });

  // incidents
  const lapsText = (laps: number[]) => {
    const u = [...new Set(laps)].sort((a, b) => a - b);
    return `${u.length === 1 ? "lap" : "laps"} ${u.slice(0, 6).join(", ")}${u.length > 6 ? " and later" : ""}`;
  };
  const pairs = new Map<string, { a: number; b: number; laps: number[]; count: number; worst: number }>();
  for (const c of data.collisions) {
    if (c.lap === null || c.lap < 1) continue;
    const [a, b] = c.userId1 < c.userId2 ? [c.userId1, c.userId2] : [c.userId2, c.userId1];
    const key = `${a}-${b}`;
    const p = pairs.get(key) ?? { a, b, laps: [], count: 0, worst: 0 };
    p.laps.push(c.lap);
    p.count++;
    p.worst = Math.max(p.worst, c.severity ?? 0);
    pairs.set(key, p);
  }
  [...pairs.values()]
    .filter((p) => p.worst >= 1 || p.count >= 2)
    .sort((x, y) => y.worst - x.worst || y.count - x.count)
    .slice(0, 8)
    .forEach((p, i) => {
      add(
        `i.col.${i + 1}`,
        `Contact between ${name(p.a)} and ${name(p.b)}: ${plural(p.count, "collision")} (${lapsText(p.laps)}), worst ${SEVERITY[p.worst] ?? "unknown"} severity`,
        [p.a, p.b],
      );
    });
  const serious = data.penalties.filter((p) => /STOP_GO|DRIVE_THROUGH/.test(p.type) || (p.seconds ?? 0) >= 5);
  serious.slice(0, 8).forEach((p, i) => {
    const what = p.seconds ? `${p.seconds}s ${words(p.type)}` : words(p.type);
    add(`i.pen.${i + 1}`, `Penalty: ${name(p.userId)} ${what} for ${words(p.infringement)}${p.otherUserId ? ` involving ${name(p.otherUserId)}` : ""}${p.lap ? ` on lap ${p.lap}` : ""}`, [p.userId]);
  });
  for (const r of data.result) {
    const id = r.userId;
    const parts: string[] = [];
    const lap1 = data.lapPositions.find((l) => l.lap === 1)?.order.indexOf(id);
    const places = data.lapPositions.map((l) => l.order.indexOf(id) + 1).filter((x) => x > 0);
    if (lap1 !== undefined && lap1 >= 0 && places.length) parts.push(`${pos(lap1 + 1)} after lap 1, lowest ${pos(Math.max(...places))}, highest ${pos(Math.min(...places))}`);
    const made = data.overtakes.filter((o) => o.overtakerId === id).length;
    const lost = data.overtakes.filter((o) => o.overtakenId === id).length;
    if (made + lost > 0) parts.push(`${plural(made, "overtake")} made, passed ${plural(lost, "time")}`);
    const hits = new Map<number, { laps: number[]; worst: number }>();
    for (const c of data.collisions) {
      if (c.lap === null || c.lap < 1 || (c.userId1 !== id && c.userId2 !== id)) continue;
      const other = c.userId1 === id ? c.userId2 : c.userId1;
      const h = hits.get(other) ?? { laps: [], worst: 0 };
      h.laps.push(c.lap);
      h.worst = Math.max(h.worst, c.severity ?? 0);
      hits.set(other, h);
    }
    const cl = [...hits].filter(([, h]) => h.worst >= 1 || h.laps.length >= 2).sort((x, y) => y[1].worst - x[1].worst || y[1].laps.length - x[1].laps.length).slice(0, 3);
    if (cl.length) parts.push(`contact with ${cl.map(([o, h]) => `${name(o)} (${plural(h.laps.length, "time")}, ${lapsText(h.laps)}, worst ${SEVERITY[h.worst]})`).join("; ")}`);
    const pen = new Map<string, number[]>();
    for (const p of data.penalties) {
      if (p.userId !== id || !p.seconds) continue;
      const k = `${p.seconds}s ${words(p.type)} for ${words(p.infringement)}`;
      pen.set(k, [...(pen.get(k) ?? []), p.lap ?? 0]);
    }
    if (pen.size) parts.push(`penalties: ${[...pen].slice(0, 4).map(([k, l]) => `${k} (${lapsText(l.filter((x) => x > 0))})`).join("; ")}`);
    if (parts.length) add(`d.${slug(id)}`, `${name(id)} in the race: ${parts.join(" · ")}`, [id]);
  }
  // The game also sends black-flag retirements that Lap Data later contradicts; only cars classified out count.
  const out = new Set(data.result.filter((r) => r.status !== "FINISHED").map((r) => r.userId));
  const retired = new Map<number, string>();
  for (const r of data.retirements) if (out.has(r.userId) && r.reason !== "FINISHED") retired.set(r.userId, words(r.reason));
  data.result
    .filter((r) => out.has(r.userId))
    .slice(0, 8)
    .forEach((r, i) => {
      const why = retired.get(r.userId);
      add(`i.ret.${i + 1}`, `Retirement: ${name(r.userId)} out after ${plural(r.numLaps, "lap")}${why ? ` (${why})` : ""}`);
    });
  const passes = new Map<number, number>();
  for (const o of data.overtakes) passes.set(o.overtakerId, (passes.get(o.overtakerId) ?? 0) + 1);
  const topPassers = [...passes].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (topPassers.length) add("i.ovt", `Most overtakes logged: ${topPassers.map(([id, c]) => `${name(id)} ${c}`).join(", ")}`);
  const finalPos = new Map(data.result.map((r) => [r.userId, r.position]));
  const lastLap = Math.max(...data.lapPositions.map((l) => l.lap), meta.totalLaps);
  data.overtakes
    .filter((o) => o.lap !== null && o.lap > lastLap - 5 && (finalPos.get(o.overtakerId) ?? 99) <= 3)
    .slice(0, 3)
    .forEach((o, i) => {
      add(`i.late.${i + 1}`, `Late pass: ${name(o.overtakerId)} passed ${name(o.overtakenId)} on lap ${o.lap}; ${name(o.overtakerId)} finished ${pos(finalPos.get(o.overtakerId) as number)}`);
    });

  // teammates
  const byTeam = new Map<number, ResultRow[]>();
  for (const r of data.result) {
    const t = data.drivers[r.userId]?.teamId;
    if (t !== undefined) byTeam.set(t, [...(byTeam.get(t) ?? []), r]);
  }
  for (const rows of byTeam.values()) {
    if (rows.length !== 2) continue;
    const [a, b] = rows;
    const q = (id: number) => data.quali?.rows.find((x) => x.userId === id)?.position;
    const qual = (r: ResultRow) => (q(r.userId) ? `qualified ${pos(q(r.userId) as number)}, ` : "");
    add(`t.${slug(a.userId)}`, `Teammates at ${data.drivers[a.userId].team}: ${name(a.userId)} (${qual(a)}finished ${pos(a.position)}) and ${name(b.userId)} (${qual(b)}finished ${pos(b.position)})`);
  }

  // history
  for (const r of roster) {
    const prior = data.history.filter((h) => h.userId === r.userId);
    if (prior.length === 0) continue;
    const fin = prior.filter((h) => h.status === "FINISHED");
    const wins = fin.filter((h) => h.position === 1).length;
    const pods = fin.filter((h) => h.position <= 3).length;
    const best = fin.length ? Math.min(...fin.map((h) => h.position)) : null;
    const last3 = prior.slice(-3).map((h) => (h.status === "FINISHED" ? pos(h.position) : "DNF")).join(", ");
    add(`h.${r.slug}`, `${r.name} before this race: ${plural(prior.length, "race")}, ${plural(wins, "win")}, ${plural(pods, "podium")}${best ? `, best finish ${pos(best)}` : ""}; last results ${last3}`);
  }
  for (const m of an.milestones) add(`h.${slug(m.userId)}.${m.key}`, `${name(m.userId)}: ${m.text}`);

  // season
  if (data.season) {
    const rank = (key: "before" | "after") => {
      const sorted = [...data.season!].sort((a, b) => b[key] - a[key] || a.userId - b.userId);
      return new Map(sorted.map((s, i) => [s.userId, i + 1]));
    };
    const before = rank("before");
    const after = rank("after");
    const leaderPts = Math.max(...data.season.map((s) => s.after));
    const sorted = [...data.season].sort((a, b) => (after.get(a.userId) ?? 0) - (after.get(b.userId) ?? 0));
    const oldLeader = [...before].find(([, p]) => p === 1)?.[0];
    const newLeader = sorted[0]?.userId;
    if (newLeader !== undefined) {
      add("s.lead", oldLeader !== undefined && oldLeader !== newLeader ? `Championship lead changed hands: ${name(newLeader)} now leads, ${name(oldLeader)} was ahead before this race` : `${name(newLeader)} leads the championship`);
    }
    for (const s of sorted) {
      const a = after.get(s.userId) as number;
      const b = before.get(s.userId) as number;
      if (a > 8 && Math.abs(a - b) < 2) continue;
      if (!data.drivers[s.userId]) continue;
      add(`s.${slug(s.userId)}`, `Standings: ${name(s.userId)} ${pos(a)} (was ${pos(b)}) on ${s.after} pts${a === 1 ? "" : `, ${leaderPts - s.after} behind the leader`}; scored ${s.after - s.before} in this race`);
    }
  }

  const lines = facts.map((f) => `[${f.id}] ${f.text}`);
  return { facts, roster, lines, chars: lines.join("\n").length };
}
