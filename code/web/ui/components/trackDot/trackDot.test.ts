import { describe, expect, it } from "vitest";
import { trackDot } from "./trackDot";

describe("trackDot", () => {
  it("renders the dot in the status variant", () => {
    expect(trackDot({ kind: "yellow" })).toBe('<span class="track-dot track-dot--yellow"></span>');
  });
});
