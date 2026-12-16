import { describe, expect, it } from "vitest";
import { tyreButton } from "./tyreButton";

describe("tyreButton", () => {
  it("wraps the tyre in a tappable tip target", () => {
    const html = tyreButton({ compound: "soft", tip: "Soft · 3 laps" });
    expect(html).toContain('data-tip="Soft · 3 laps"');
    expect(html).toContain('aria-label="Soft · 3 laps"');
    expect(html).toContain("tyre--soft");
  });

  it("escapes the tip", () => {
    const html = tyreButton({ compound: "soft", tip: '<script>"x"</script>' });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
