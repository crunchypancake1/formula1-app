import { describe, expect, it } from "vitest";
import { button, buttonClass } from "./button";

describe("button", () => {
  it("composes the class list from its variants", () => {
    expect(buttonClass({})).toBe("button");
    expect(buttonClass({ variant: "ghost", block: true })).toBe("button button--ghost button--block");
    expect(buttonClass({ size: "small" })).toBe("button button--small");
  });

  it("renders data attributes the views listen for", () => {
    expect(button({ label: "Try again", data: { retry: "" } })).toBe('<button type="button" class="button" data-retry="">Try again</button>');
  });

  it("escapes the label and data values", () => {
    const html = button({ label: "<script>", data: { x: '"><script>' } });
    expect(html).not.toContain("<script>");
  });
});
