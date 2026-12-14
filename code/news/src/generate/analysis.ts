import type { HistoryRow, RaceData, ResultRow } from "./data/types";

export interface Battle {
  a: number;
  b: number;
  startLap: number;
  endLap: number;
  laps: number;
  closest: number;
  aheadAtEnd: number;
  swapped: boolean;
}

export interface LeadStint {
  userId: number;
  from: number;
  to: number;
}

export interface Mover {
  userId: number;
  from: number;
  to: number;
}

export interface Milestone {
  userId: number;
  key: string;
  text: string;
}

export interface Analysis {
  cumulative: Record<number, number[]>;
  leaders: LeadStint[];
  lap1: Mover[];
  battles: Battle[];
  milestones: Milestone[];
  winnerGapAt: { lap: number; gap: number }[];
  topStopCount: number;
}

export const isFinisher = (r: ResultRow) => r.status === "FINISHED";

/** Cumulative seconds per lap, up to the first missing lap. */
export function cumulative(laps: RaceData["laps"]): Record<number, number[]> {
  const out: Record<number, number[]> = {};
  for (const [id, arr] of Object.entries(laps)) {
    const cum: number[] = [];
    let total = 0;
    for (const ms of arr) {
      if (ms === null || ms === undefined) break;
      total += ms / 1000;
      cum.push(total);
    }
    out[Number(id)] = cum;
  }
  return out;
}

export function leadStints(data: RaceData): LeadStint[] {
  const out: LeadStint[] = [];
  for (const lp of data.lapPositions) {
    if (data.meta.totalLaps > 0 && lp.lap > data.meta.totalLaps) continue;
    const leader = lp.order[0];
    if (leader === undefined) continue;
    const last = out[out.length - 1];
    if (last && last.userId === leader && last.to === lp.lap - 1) last.to = lp.lap;
    else out.push({ userId: leader, from: lp.lap, to: lp.lap });
  }
  return out;
}

export function lapOneMovers(data: RaceData): Mover[] {
  const first = data.lapPositions.find((l) => l.lap === 1);
  if (!first) return [];
  const grid = new Map(data.result.map((r) => [r.userId, r.grid]));
  const movers: Mover[] = [];
  first.order.forEach((userId, i) => {
    const from = grid.get(userId);
    if (from && Math.abs(from - (i + 1)) >= 3) movers.push({ userId, from, to: i + 1 });
  });
  return movers.sort((a, b) => Math.abs(b.from - b.to) - Math.abs(a.from - a.to)).slice(0, 4);
}

/** Pairs within 1.0 s at the line for three or more consecutive laps. */
export function findBattles(cum: Record<number, number[]>, maxBattles = 5): Battle[] {
  const maxLap = Math.max(0, ...Object.values(cum).map((c) => c.length));
  interface Run {
    a: number;
    b: number;
    start: number;
    last: number;
    closest: number;
    aheadAtStart: number;
    aheadAtEnd: number;
    swapped: boolean;
  }
  const open = new Map<string, Run>();
  const done: Run[] = [];

  for (let lap = 1; lap <= maxLap; lap++) {
    const running = Object.entries(cum)
      .filter(([, c]) => c.length >= lap)
      .map(([id, c]) => ({ id: Number(id), t: c[lap - 1] }))
      .sort((x, y) => x.t - y.t);
    const seen = new Set<string>();
    for (let i = 0; i + 1 < running.length; i++) {
      const gapSec = running[i + 1].t - running[i].t;
      if (gapSec >= 1.0) continue;
      const ahead = running[i].id;
      const behind = running[i + 1].id;
      const key = ahead < behind ? `${ahead}-${behind}` : `${behind}-${ahead}`;
      seen.add(key);
      const run = open.get(key);
      if (run && run.last === lap - 1) {
        run.last = lap;
        run.closest = Math.min(run.closest, gapSec);
        if (run.aheadAtEnd !== ahead) run.swapped = true;
        run.aheadAtEnd = ahead;
      } else {
        if (run) done.push(run);
        open.set(key, { a: ahead, b: behind, start: lap, last: lap, closest: gapSec, aheadAtStart: ahead, aheadAtEnd: ahead, swapped: false });
      }
    }
  }
  done.push(...open.values());

  return done
    .filter((r) => r.last - r.start + 1 >= 3)
    .map((r) => ({
      a: r.aheadAtStart,
      b: r.aheadAtStart === r.a ? r.b : r.a,
      startLap: r.start,
      endLap: r.last,
      laps: r.last - r.start + 1,
      closest: r.closest,
      aheadAtEnd: r.aheadAtEnd,
      swapped: r.swapped,
    }))
    .sort((x, y) => y.laps - x.laps || x.closest - y.closest)
    .slice(0, maxBattles);
}

const podium = (h: HistoryRow) => h.status === "FINISHED" && h.position <= 3;
const win = (h: HistoryRow) => h.status === "FINISHED" && h.position === 1;

function streak(rows: HistoryRow[], pred: (h: HistoryRow) => boolean): number {
  let n = 0;
  for (let i = rows.length - 1; i >= 0 && pred(rows[i]); i--) n++;
  return n;
}

export function milestonesFor(data: RaceData): Milestone[] {
  const out: Milestone[] = [];
  // With fewer than three earlier races on record "first race" is an artefact of what is stored.
  if (new Set(data.history.map((h) => h.sessionUid)).size < 3) return out;
  for (const r of data.result) {
    const prior = data.history.filter((h) => h.userId === r.userId);
    const asRow: HistoryRow = {
      userId: r.userId,
      sessionUid: data.meta.sessionUid,
      startedAt: data.meta.startedAt,
      trackId: data.trackId,
      position: r.position,
      grid: r.grid,
      status: r.status,
      points: r.points,
    };
    const add = (key: string, text: string) => out.push({ userId: r.userId, key, text });
    if (prior.length === 0) {
      add("firstrace", "first league race on record");
      continue;
    }
    const finished = isFinisher(r);
    if (finished && r.position === 1 && !prior.some(win)) add("firstwin", "first career win");
    else if (finished && r.position <= 3 && !prior.some(podium) && r.position > 1) add("firstpodium", "first career podium");
    if (r.points !== null && r.points > 0 && prior.every((h) => !h.points)) add("firstpoints", "first points finish");
    if (finished && r.position > 1) {
      const bestBefore = Math.min(...prior.filter((h) => h.status === "FINISHED").map((h) => h.position), Infinity);
      if (Number.isFinite(bestBefore) && r.position < bestBefore && !(r.position <= 3 && !prior.some(podium))) {
        add("careerbest", `career-best finish (previous best P${bestBefore})`);
      }
    }
    const sameTrack = prior.filter((h) => h.trackId === data.trackId && h.status === "FINISHED");
    if (finished && sameTrack.length > 0 && r.position < Math.min(...sameTrack.map((h) => h.position)) && r.position > 1) {
      add("trackbest", `best result at ${data.meta.track} (previous best P${Math.min(...sameTrack.map((h) => h.position))})`);
    }
    const wins = streak(prior, win);
    if (finished && r.position === 1 && wins >= 1) add("winstreak", `${wins + 1} wins in a row`);
    else if (wins >= 2 && !(finished && r.position === 1)) add("winstreakended", `win streak of ${wins} ended`);
    const pods = streak(prior, podium);
    if (podium(asRow) && pods >= 2) add("podiumstreak", `${pods + 1} podiums in a row`);
    else if (!podium(asRow) && pods >= 3) add("podiumstreakended", `podium streak of ${pods} ended`);
  }
  return out;
}

/** Gap between P1 and P2 at the line on a handful of laps. */
export function leaderGaps(data: RaceData, cum: Record<number, number[]>): { lap: number; gap: number }[] {
  const total = data.lapPositions.length;
  if (total < 4) return [];
  const picks = [...new Set([Math.round(total * 0.25), Math.round(total * 0.5), Math.round(total * 0.75)])].filter((l) => l >= 1);
  const out: { lap: number; gap: number }[] = [];
  for (const lap of picks) {
    const lp = data.lapPositions.find((l) => l.lap === lap);
    const [p1, p2] = lp?.order ?? [];
    const a = cum[p1]?.[lap - 1];
    const b = cum[p2]?.[lap - 1];
    if (a !== undefined && b !== undefined && b >= a) out.push({ lap, gap: b - a });
  }
  return out;
}

export function analyse(data: RaceData): Analysis {
  const cum = cumulative(data.laps);
  const stopCounts = new Map<number, number>();
  for (const r of data.result) if (r.stintCompounds.length > 0) stopCounts.set(r.stops, (stopCounts.get(r.stops) ?? 0) + 1);
  const mode = [...stopCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
  return {
    cumulative: cum,
    leaders: leadStints(data),
    lap1: lapOneMovers(data),
    battles: findBattles(cum),
    milestones: milestonesFor(data),
    winnerGapAt: leaderGaps(data, cum),
    topStopCount: mode,
  };
}
