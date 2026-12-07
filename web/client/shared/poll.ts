export interface PollOptions<T> {
  url: string;
  intervalMs: number;
  onData: (data: T) => void;
  /** Called with the number of consecutive failures after each failed request. */
  onError?: (failures: number) => void;
}

/** Polls `url`, never overlapping requests; a failure is reported rather than swallowed. */
export function startPolling<T>({ url, intervalMs, onData, onError }: PollOptions<T>): { refresh: () => void } {
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tick = async () => {
    try {
      const res = await fetch(url, { headers: { accept: "application/json" } });
      const data = (await res.json()) as T;
      failures = 0;
      onData(data);
    } catch {
      failures += 1;
      onError?.(failures);
    }
    timer = setTimeout(tick, intervalMs);
  };

  void tick();
  return {
    refresh() {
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
