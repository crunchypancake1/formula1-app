import { describe, expect, it } from "vitest";
import { tyreWear } from "./tyreWear";

describe("tyreWear", () => {
  it("shows each corner's wear and drives its colour from a custom property", () => {
    const html = tyreWear({ corners: [{ label: "FL", wear: 12.44 }] });
    expect(html).toContain("12.4%");
    expect(html).toContain('style="--wear: 12.44"');
  });

  it("clamps out-of-range wear", () => {
    expect(tyreWear({ corners: [{ label: "FL", wear: 140 }] })).toContain("--wear: 100");
    expect(tyreWear({ corners: [{ label: "FL", wear: -3 }] })).toContain("--wear: 0");
  });

  it("greys out an unknown corner", () => {
    const html = tyreWear({ corners: [{ label: "RR", wear: null }] });
    expect(html).toContain("tyre-wear__corner--unknown");
    expect(html).not.toContain("--wear");
    expect(html).toContain("—");
  });

  it("escapes the label", () => {
    expect(tyreWear({ corners: [{ label: "<script>", wear: 1 }] })).not.toContain("<script>");
  });
});
