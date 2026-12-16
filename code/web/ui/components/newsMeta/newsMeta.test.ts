import { describe, expect, it } from "vitest";
import { newsMeta } from "./newsMeta";

describe("newsMeta", () => {
  it("renders the kicker", () => {
    expect(newsMeta({ text: "Monza · 7 September 2026" })).toBe('<div class="news-meta">Monza · 7 September 2026</div>');
  });

  it("escapes the text", () => {
    expect(newsMeta({ text: "<script>" })).not.toContain("<script>");
  });
});
