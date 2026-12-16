import { describe, expect, it } from "vitest";
import { stickyBar, stickyBarFrame } from "./stickyBar";

describe("stickyBar", () => {
  it("frames a hidden bar the view reveals on scroll", () => {
    expect(stickyBarFrame({ id: "sticky" })).toBe('<div id="sticky" class="sticky-bar" hidden></div>');
  });

  it("shows the track status, readout and personal link", () => {
    const html = stickyBar({ kind: "yellow", label: "YELLOW", readout: { text: "LAP 12 / 50" }, yourRace: true });
    expect(html).toContain("track-dot--yellow");
    expect(html).toContain("LAP 12 / 50");
    expect(html).toContain('href="/me"');
  });

  it("marks a ticking clock readout", () => {
    expect(stickyBar({ kind: "green", label: "GREEN", readout: { text: "—", clock: true }, yourRace: false })).toContain("data-clock");
  });

  it("escapes the label and readout", () => {
    expect(stickyBar({ kind: "green", label: "<script>", readout: { text: "<script>" }, yourRace: false })).not.toContain("<script>");
  });
});
