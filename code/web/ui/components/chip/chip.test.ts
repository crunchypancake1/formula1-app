import { describe, expect, it } from "vitest";
import { chip } from "./chip";

describe("chip", () => {
  it("renders the label in its tone", () => {
    expect(chip({ tone: "amber", label: "+5s" })).toBe('<span class="chip chip--amber">+5s</span>');
  });

  it("escapes the label", () => {
    expect(chip({ tone: "grey", label: "<script>" })).not.toContain("<script>");
  });
});
