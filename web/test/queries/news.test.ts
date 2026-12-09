import { describe, it, expect } from "vitest";
import { readArticle, readArticles, type Article, type ArticleSummary } from "../../worker/queries/news";

const summary: ArticleSummary = {
  slug: "circuit-zandvoort-2026-11-29",
  headline: "A headline",
  standfirst: "A standfirst.",
  track: "Circuit Zandvoort",
  published_at: new Date("2026-11-29T21:00:00Z"),
};

describe("readArticles", () => {
  it("passes the newest-first rows through", async () => {
    expect(await readArticles(async () => [summary])).toEqual([summary]);
  });
});

describe("readArticle", () => {
  it("returns the one article for a slug", async () => {
    const article: Article = { ...summary, body: "x", results: [], standings: [], updated_at: summary.published_at };
    expect((await readArticle(async () => [article]))?.slug).toBe("circuit-zandvoort-2026-11-29");
  });

  it("returns null for an unknown or unpublished slug", async () => {
    expect(await readArticle(async () => [])).toBeNull();
  });
});
