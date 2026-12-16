import { describe, expect, it } from "vitest";
import { newsList } from "./newsList";

describe("newsList", () => {
  it("lists composed cards", () => {
    expect(newsList({ cards: ["<li>a</li>"] })).toBe('<ul class="news-list"><li>a</li></ul>');
  });

  it("says so when there are no reports", () => {
    expect(newsList({ cards: [] })).toContain("No race reports yet.");
  });
});
