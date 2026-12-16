import { describe, expect, it } from "vitest";
import { THEME_COLOR } from "../../theme";
import { newsPage } from "./newsPage";

describe("newsPage", () => {
  it("is a full document with the theme colour and navigation", () => {
    const html = newsPage({ title: "Race reports", heading: "Race reports", body: "<p>x</p>" });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain(`content="${THEME_COLOR}"`);
    expect(html).toContain('href="/news"');
    expect(html).toContain('<h1 class="news-page__title">Race reports</h1><p>x</p>');
  });

  it("leaves out the heading when the body supplies its own", () => {
    expect(newsPage({ title: "t", body: "<article></article>" })).not.toContain("news-page__title");
  });

  it("escapes the title and heading", () => {
    const html = newsPage({ title: "<script>", heading: "<script>", body: "" });
    expect(html).not.toContain("<script>");
  });
});
