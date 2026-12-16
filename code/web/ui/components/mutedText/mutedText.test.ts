import { describe, expect, it } from "vitest";
import { mutedText } from "./mutedText";

describe("mutedText", () => {
  it("renders a dim paragraph by default and a hint when given", () => {
    expect(mutedText({ text: "No events yet." })).toBe('<p class="muted">No events yet.</p>');
    expect(mutedText({ text: "Restricted.", hint: "Switch it.", tag: "div" })).toBe('<div class="muted">Restricted.<span class="hint">Switch it.</span></div>');
  });

  it("escapes text and hint", () => {
    expect(mutedText({ text: "<script>", hint: "<script>" })).not.toContain("<script>");
  });
});
