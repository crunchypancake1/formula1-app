export function parseMs(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function formatLapTime(v: string | number | null | undefined): string {
  const ms = parseMs(v);
  if (ms === null) return "—";
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const millis = Math.floor(ms % 1000);
  return `${minutes}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

/** A gap in milliseconds as `+1.234`; "—" when unknown or zero. */
export function formatGap(ms: string | number | null | undefined): string {
  const n = parseMs(ms);
  if (n === null || n === 0) return "—";
  return `+${(n / 1000).toFixed(3)}`;
}

/** Rolls over to h:mm:ss past the hour; "83:12" reads as a broken clock. */
export function formatClock(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined) return "—";
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

/** Total race time in seconds as `1:32:05.123`. */
export function formatRaceTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
  const totalMs = Math.round(seconds * 1000);
  const h = Math.floor(totalMs / 3_600_000);
  const m = Math.floor((totalMs % 3_600_000) / 60_000);
  const s = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  const tail = `${String(s).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${tail}` : `${m}:${tail}`;
}

export function displayEnum(value: string | null | undefined): string {
  if (!value) return "";
  const m = /^UNKNOWN_(\d+)$/.exec(value);
  if (m) return `Unknown (${m[1]})`;
  return value
    .split("_")
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(" ");
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(s: unknown): string {
  return String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** `+1 LAP` / `+3 LAPS`. */
export function formatLapsDown(n: number): string {
  return `+${n} LAP${n === 1 ? "" : "S"}`;
}

const SEGMENT_LABEL: Record<string, string> = {
  PRACTICE_1: "P1",
  PRACTICE_2: "P2",
  PRACTICE_3: "P3",
  SHORT_PRACTICE: "Practice",
  QUALIFYING_1: "Q1",
  QUALIFYING_2: "Q2",
  QUALIFYING_3: "Q3",
  SHORT_QUALIFYING: "Qualifying",
  ONE_SHOT_QUALIFYING: "One-shot",
  SPRINT_SHOOTOUT_1: "SQ1",
  SPRINT_SHOOTOUT_2: "SQ2",
  SPRINT_SHOOTOUT_3: "SQ3",
  SHORT_SPRINT_SHOOTOUT: "Shootout",
  ONE_SHOT_SPRINT_SHOOTOUT: "One-shot",
};

export function segmentLabel(sessionType: string): string | null {
  return SEGMENT_LABEL[sessionType] ?? null;
}
