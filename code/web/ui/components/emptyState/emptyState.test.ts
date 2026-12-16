import { describe, expect, it } from "vitest";
import { emptyState } from "./emptyState";

describe("emptyState", () => {
  it("renders heading, message and actions", () => {
    const html = emptyState({ heading: "No session", message: "Nothing yet", icon: "clock", actions: ["<a>go</a>"] });
    expect(html).toContain("empty-state__icon");
    expect(html).toContain(">No session<");
    expect(html).toContain("<a>go</a>");
  });

  it("has no icon unless asked", () => {
    expect(emptyState({ heading: "x", message: "y" })).not.toContain("<svg");
  });

  it("escapes heading and message", () => {
    expect(emptyState({ heading: "<script>", message: "<script>" })).not.toContain("<script>");
  });
});
