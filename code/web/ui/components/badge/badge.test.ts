import { describe, expect, it } from "vitest";
import { badge } from "./badge";

describe("badge", () => {
  it("shows a pulsing dot while live", () => {
    expect(badge({ kind: "live" })).toContain("badge__dot");
    expect(badge({ kind: "live" })).toContain("LIVE");
  });

  it("is a plain label once finished", () => {
    const html = badge({ kind: "finished" });
    expect(html).toContain("badge--finished");
    expect(html).not.toContain("badge__dot");
  });
});
