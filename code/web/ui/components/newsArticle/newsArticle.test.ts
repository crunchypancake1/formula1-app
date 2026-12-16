import { describe, expect, it } from "vitest";
import { newsArticle } from "./newsArticle";

describe("newsArticle", () => {
  it("lays out kicker, headline, standfirst and body", () => {
    const html = newsArticle({ meta: "Monza", headline: "Leclerc wins", standfirst: "Flawless.", bodyHtml: "<p>Body</p>" });
    expect(html).toContain("news-meta");
    expect(html).toContain("Leclerc wins");
    expect(html).toContain("Flawless.");
    expect(html).toContain('<div class="news-article__body"><p>Body</p></div>');
  });

  it("escapes everything except the already-rendered body", () => {
    const html = newsArticle({ meta: "<script>", headline: "<script>", standfirst: "<script>", bodyHtml: "<p>ok</p>" });
    expect(html).not.toContain("<script>");
    expect(html).toContain("<p>ok</p>");
  });
});
