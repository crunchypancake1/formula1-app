import { describe, expect, it } from "vitest";
import { banner } from "./banner";

describe("banner", () => {
  it("centres a heading, message and optional action", () => {
    const html = banner({ heading: "You retired", message: "Result soon", action: "<a>Follow</a>" });
    expect(html).toContain('<h2 class="banner__heading">You retired</h2>');
    expect(html).toContain("<a>Follow</a>");
  });

  it("escapes heading and message", () => {
    expect(banner({ heading: "<script>", message: "<script>" })).not.toContain("<script>");
  });
});
