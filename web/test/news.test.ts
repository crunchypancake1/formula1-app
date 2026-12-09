import { describe, it, expect } from "vitest";
import { escapeHtml, isSlug, renderArticle, renderBody, renderNewsIndex } from "../worker/news";
import type { Article } from "../worker/queries/news";

const article: Article = {
  slug: "circuit-zandvoort-2026-11-29",
  headline: "Mads wins <at> Zandvoort",
  standfirst: "Level on points & ahead on countback.",
  track: "Circuit Zandvoort",
  body: "First paragraph.\n\n## Midfield\n\nSecond <b>paragraph</b>.",
  results: [{ session: "Race", rows: [{ position: 1, driver: "Mads", team: "Ferrari", detail: "1:30:00.000", points: 40 }] }],
  standings: [{ position: 1, driver: "Mads", points: 120, change: 2 }],
  published_at: new Date("2026-11-29T21:00:00Z"),
  updated_at: new Date("2026-11-29T21:00:00Z"),
};

describe("renderArticle", () => {
  it("escapes everything stored", () => {
    const html = renderArticle(article);
    expect(html).toContain("Mads wins &lt;at&gt; Zandvoort");
    expect(html).toContain("Level on points &amp; ahead on countback.");
    expect(html).toContain("Second &lt;b&gt;paragraph&lt;/b&gt;.");
    expect(html).not.toContain("<b>");
  });

  it("renders results and standings tables", () => {
    const html = renderArticle(article);
    expect(html).toContain("<h3>Race</h3>");
    expect(html).toContain("<td>40</td>");
    expect(html).toContain("▲2");
  });

  it("only mentions an update when the article changed after publishing", () => {
    expect(renderArticle(article)).not.toContain("updated");
    expect(renderArticle({ ...article, updated_at: new Date("2026-12-01T10:00:00Z") })).toContain("updated 1 December 2026");
  });
});

describe("renderBody", () => {
  it("turns blank-line blocks into paragraphs and ## into subheadings", () => {
    expect(renderBody(article.body)).toBe("<p>First paragraph.</p>\n<h2>Midfield</h2>\n<p>Second &lt;b&gt;paragraph&lt;/b&gt;.</p>");
  });
});

describe("renderNewsIndex", () => {
  it("links each article by slug", () => {
    expect(renderNewsIndex([article])).toContain('href="/news/circuit-zandvoort-2026-11-29"');
  });

  it("says so when there are no reports yet", () => {
    expect(renderNewsIndex([])).toContain("No race reports yet");
  });
});

describe("helpers", () => {
  it("accepts only url-safe slugs", () => {
    expect(isSlug("circuit-zandvoort-2026-11-29")).toBe(true);
    expect(isSlug("../etc")).toBe(false);
  });

  it("escapes HTML metacharacters", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  });
});
