import { describe, expect, it } from "vitest";
import { stat } from "./stat";

describe("stat", () => {
  it("pairs a value with its label", () => {
    const html = stat({ value: "12 / 50", label: "LAP", size: "lg" });
    expect(html).toContain('class="stat stat--lg"');
    expect(stat({ value: "1", label: "x", align: "start" })).toContain("stat--start");
    expect(html).toContain(">12 / 50<");
    expect(html).toContain(">LAP<");
  });

  it("marks a value the clock ticks", () => {
    expect(stat({ value: "—", label: "Time left", clock: true })).toContain("data-clock");
    expect(stat({ value: "1", label: "x" })).not.toContain("data-clock");
  });

  it("escapes value and label", () => {
    expect(stat({ value: "<script>", label: "<script>" })).not.toContain("<script>");
  });
});
