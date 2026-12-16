import { describe, expect, it } from "vitest";
import { note } from "./note";

describe("note", () => {
  it("renders small dim text, optionally fainter and addressable", () => {
    expect(note({ text: "Provisional" })).toBe('<span class="note">Provisional</span>');
    expect(note({ text: "updated lap 3", dim: true })).toContain("note--dim");
    expect(note({ text: "", id: "board-note" })).toContain('id="board-note"');
  });

  it("escapes the text and id", () => {
    expect(note({ text: "<script>", id: '"><script>' })).not.toContain("<script>");
  });
});
