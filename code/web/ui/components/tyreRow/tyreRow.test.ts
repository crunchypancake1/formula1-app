import { describe, expect, it } from "vitest";
import { tyreRow } from "./tyreRow";

describe("tyreRow", () => {
  it("folds identical sets into a multiplier", () => {
    expect(tyreRow({ tyre: "<i>t</i>", count: 2, wear: "new", remaining: "12 laps left" })).toContain("×2");
    expect(tyreRow({ tyre: "<i>t</i>", wear: "new", remaining: "12 laps left" })).not.toContain("tyre-row__count");
  });

  it("flags the fitted set", () => {
    const html = tyreRow({ tyre: "", wear: "34%", remaining: "14 laps left", fitted: true });
    expect(html).toContain("tyre-row--fitted");
    expect(html).toContain("Fitted");
  });

  it("escapes wear and remaining", () => {
    expect(tyreRow({ tyre: "", wear: "<script>", remaining: "<script>" })).not.toContain("<script>");
  });
});
