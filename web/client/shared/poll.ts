export interface PollOptions<T> {
  url: string;
  intervalMs: number;
  onData: (data: T) => void;
  /** Called with the number of consecutive failures after each failed request. */
  onError?: (failures: number) => void;
  /** Called after repeated non-JSON replies (an expired Access session answers with an HTML login page). */
  reload?: () => void;
}

const RELOAD_AFTER = 3;

/** Polls `url`; one request is in flight at a time and one timer is ever pending. */
export function startPolling<T>({
  url,
  intervalMs,
  onData,
  onError,
  reload = () => location.reload(),
}: PollOptions<T>): { refresh: () => void } {
  let failures = 0;
  let nonJson = 0;
  let inFlight = false;
  let pending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = (delay: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(tick, delay);
  };

  async function tick(): Promise<void> {
    if (inFlight) {
      pending = true;
      return;
    }
    inFlight = true;
    try {
      const res = await fetch(url, { headers: { accept: "application/json" }, redirect: "manual" });
      const isJson = res.type !== "opaqueredirect" && !res.redirected && (res.headers.get("content-type") ?? "").includes("json");
      if (!isJson) {
        nonJson += 1;
        throw new Error("not json");
      }
      const data = (await res.json()) as T;
      failures = 0;
      nonJson = 0;
      onData(data);
    } catch {
      failures += 1;
      onError?.(failures);
      if (nonJson >= RELOAD_AFTER) {
        nonJson = 0;
        reload();
      }
    } finally {
      inFlight = false;
    }
    if (pending) {
      pending = false;
      schedule(0);
    } else {
      schedule(intervalMs);
    }
  }

  void tick();
  return {
    refresh() {
      if (inFlight) {
        pending = true;
        return;
      }
      if (timer) clearTimeout(timer);
      void tick();
    },
  };
}

/** Counts a displayed clock down between polls. */
export class ClockAnchor {
  private value: number | null = null;
  private at = 0;
  private paused = false;

  set(valueSec: number | null | undefined, paused: boolean | null | undefined): void {
    this.value = valueSec ?? null;
    this.at = Date.now();
    this.paused = !!paused;
  }

  current(): number | null {
    if (this.value === null) return null;
    if (this.paused) return this.value;
    return Math.max(0, this.value - (Date.now() - this.at) / 1000);
  }
}
