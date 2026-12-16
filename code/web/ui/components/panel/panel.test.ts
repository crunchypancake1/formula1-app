import { describe, expect, it } from "vitest";
import { panel } from "./panel";

describe("panel", () => {
  it("wraps the body and adds a head only when titled", () => {
    expect(panel({ body: "<p>x</p>" })).toBe('<section class="panel"><p>x</p></section>');
    expect(panel({ title: "Battle", body: "<p>x</p>" })).toContain('<div class="panel-head">');
  });

  it("can carry an id for live updates", () => {
    expect(panel({ id: "feed", body: "" })).toContain('id="feed"');
  });

  it("escapes the title and id but not the composed body", () => {
    const html = panel({ id: '"><script>', title: "<script>", body: "<em>ok</em>" });
    expect(html).not.toContain("<script>");
    expect(html).toContain("<em>ok</em>");
  });
});
