import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startPolling } from "../../client/shared/poll";

function response(body: unknown, init: { json?: boolean; type?: string } = {}) {
  const json = init.json ?? true;
  return {
    type: init.type ?? "basic",
    redirected: false,
    headers: { get: () => (json ? "application/json" : "text/html") },
    json: async () => body,
  } as unknown as Response;
}

describe("startPolling", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps a single poll loop when refresh is called while a request is in flight", async () => {
    let resolve!: (r: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((r) => (resolve = r)));
    vi.stubGlobal("fetch", fetchMock);

    const poller = startPolling({ url: "/x", intervalMs: 1000, onData: () => {} });
    poller.refresh();
    poller.refresh();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolve(response({}));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(2); // the pending refresh runs once

    fetchMock.mockImplementation(async () => response({}));
    fetchMock.mockClear();
    resolve(response({}));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(11);
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(9);
  });

  it("reports consecutive failures and resets after a success", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("x")).mockRejectedValueOnce(new Error("x")).mockResolvedValue(response({ ok: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    const errors: number[] = [];
    const data = vi.fn();

    startPolling({ url: "/x", intervalMs: 100, onData: data, onError: (n) => errors.push(n) });
    await vi.advanceTimersByTimeAsync(350);

    expect(errors).toEqual([1, 2]);
    expect(data).toHaveBeenCalledWith({ ok: 1 });
  });

  it("reloads the page after repeated non-JSON replies, such as an expired Access login", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response("<html>", { json: false })));
    const reload = vi.fn();

    startPolling({ url: "/x", intervalMs: 100, onData: () => {}, reload });
    await vi.advanceTimersByTimeAsync(350);

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("treats an opaque redirect as non-JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({}, { type: "opaqueredirect" })));
    const reload = vi.fn();

    startPolling({ url: "/x", intervalMs: 100, onData: () => {}, reload });
    await vi.advanceTimersByTimeAsync(350);

    expect(reload).toHaveBeenCalled();
  });
});
