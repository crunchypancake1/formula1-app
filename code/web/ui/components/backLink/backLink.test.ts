import { describe, expect, it } from "vitest";
import { backLink } from "./backLink";

describe("backLink", () => {
  it("links back with an arrow", () => {
    expect(backLink({ href: "/", label: "Dashboard" })).toBe('<a class="back-link" href="/">← Dashboard</a>');
  });

  it("escapes the href and label", () => {
    expect(backLink({ href: '"><script>', label: "<script>" })).not.toContain("<script>");
  });
});
