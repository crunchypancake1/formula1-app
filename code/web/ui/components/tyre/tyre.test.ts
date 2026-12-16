import { describe, expect, it } from "vitest";
import { tyre, tyreCompound } from "./tyre";

describe("tyre", () => {
  it("maps the game's visual compound to a variant", () => {
    expect(tyreCompound("SOFT")).toBe("soft");
    expect(tyreCompound("INTER")).toBe("inter");
    expect(tyreCompound(null)).toBe("unknown");
    expect(tyreCompound("C3")).toBe("unknown");
  });

  it("renders the compound letter in its variant class", () => {
    expect(tyre({ compound: "medium" })).toBe('<span class="tyre tyre--medium">M</span>');
    expect(tyre({ compound: "unknown" })).toContain(">?<");
  });
});
