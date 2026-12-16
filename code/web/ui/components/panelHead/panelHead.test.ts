import { describe, expect, it } from "vitest";
import { panelHead } from "./panelHead";

describe("panelHead", () => {
  it("puts the aside beside the title", () => {
    const html = panelHead({ title: "Battle", aside: "<span>x</span>" });
    expect(html).toContain('<h2 class="panel-head__title">Battle</h2><span>x</span>');
  });

  it("can name the title element for live updates", () => {
    expect(panelHead({ title: "Leaderboard", titleId: "board-title" })).toContain('id="board-title"');
  });

  it("escapes the title and id", () => {
    const html = panelHead({ title: "<script>", titleId: '"><script>' });
    expect(html).not.toContain("<script>");
  });
});
