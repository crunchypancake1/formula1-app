/** Every number the writer sees is formatted here, once. */

export function lapTime(ms: number): string {
  const m = Math.floor(ms / 60000);
  const rest = ms - m * 60000;
  const s = Math.floor(rest / 1000);
  const milli = Math.round(rest - s * 1000);
  return `${m}:${String(s).padStart(2, "0")}.${String(milli).padStart(3, "0")}`;
}

/** Race durations: 45:05.123 under an hour, 1:05:05.123 above. */
export function raceTime(seconds: number): string {
  const total = Math.round(seconds * 1000);
  const h = Math.floor(total / 3_600_000);
  const rest = total - h * 3_600_000;
  const lap = lapTime(rest);
  return h > 0 ? `${h}:${lap.padStart(9, "0")}` : lap;
}

export function gap(seconds: number): string {
  return `+${seconds.toFixed(3)}s`;
}

export function pos(n: number): string {
  return `P${n}`;
}

export function signedPlaces(n: number): string {
  const abs = Math.abs(n);
  return `${n > 0 ? "+" : "-"}${abs} ${abs === 1 ? "place" : "places"}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function words(code: string): string {
  return code.toLowerCase().replace(/_/g, " ").replace(/\bstop go\b/, "stop-go");
}

const TYRES: Record<number, string> = { 7: "intermediate", 8: "wet", 16: "soft", 17: "medium", 18: "hard" };

export function tyre(code: number): string {
  return TYRES[code] ?? "unknown";
}

export function slugOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
