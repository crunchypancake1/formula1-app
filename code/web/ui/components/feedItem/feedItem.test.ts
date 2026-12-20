import { describe, expect, it } from "vitest";
import { feedItem } from "./feedItem";

describe("feedItem", () => {
  it("composes the icon, driver, detail and chip", () => {
    const html = feedItem({
      when: "L12",
      icon: "flag-yellow",
      driver: { name: "Perez", team: "CADILLAC" },
      headline: "Track limits",
      detail: "Turn 4",
      chip: { tone: "amber", label: "+5s" },
    });
    expect(html).toContain(">L12<");
    expect(html).toContain("flag-icon__yellow");
    expect(html).toContain('style="--team-text: #');
    expect(html).toContain("Turn 4");
    expect(html).toContain('<span class="feed-item__chip"><span class="chip chip--amber">');
  });

  it("omits what is absent", () => {
    const html = feedItem({ when: "0:10", icon: "none", headline: "Lights out" });
    expect(html).not.toContain("feed-item__driver");
    expect(html).not.toContain("feed-item__detail");
    expect(html).not.toContain("chip");
  });

  it("escapes every supplied string", () => {
    const html = feedItem({ when: "<script>", icon: "none", driver: { name: "<script>", team: "<script>" }, headline: "<script>", detail: "<script>", chip: { tone: "grey", label: "<script>" } });
    expect(html).not.toContain("<script>");
  });
});
