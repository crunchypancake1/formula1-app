import { describe, expect, it } from "vitest";
import { newsCard } from "./newsCard";

const base = { slug: "monza-2026", meta: "Monza", headline: "Leclerc wins", standfirst: "A flawless drive." };

describe("newsCard", () => {
  it("links the whole card to its article", () => {
    const html = newsCard(base);
    expect(html).toContain('href="/news/monza-2026"');
    expect(html).toContain("Leclerc wins");
    expect(html).toContain("A flawless drive.");
  });

  it("copes without a standfirst", () => {
    expect(newsCard({ ...base, standfirst: null })).toContain('<p class="news-card__standfirst"></p>');
  });

  it("escapes every supplied string", () => {
    const html = newsCard({ slug: '"><script>', meta: "<script>", headline: "<script>", standfirst: "<script>" });
    expect(html).not.toContain("<script>");
  });
});
