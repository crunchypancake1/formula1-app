import { describe, expect, it } from "vitest";
import { buttonLink } from "./buttonLink";

describe("buttonLink", () => {
  it("renders an anchor with the button styling", () => {
    expect(buttonLink({ href: "/me", label: "Your race →", size: "compact" })).toBe('<a class="button button--compact" href="/me">Your race →</a>');
  });

  it("escapes the href and label", () => {
    const html = buttonLink({ href: '"><script>', label: "<script>" });
    expect(html).not.toContain("<script>");
  });
});
