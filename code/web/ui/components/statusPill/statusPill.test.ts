import { describe, expect, it } from "vitest";
import { statusPill } from "./statusPill";

describe("statusPill", () => {
  it("colours a driver status through the chip tones", () => {
    expect(statusPill({ kind: "pit", label: "PIT" })).toContain("chip--blue");
    expect(statusPill({ kind: "penalty", label: "+5s" })).toContain("chip--amber");
    expect(statusPill({ kind: "overtake", label: "BOOST" })).toContain("chip--green");
    expect(statusPill({ kind: "dnf", label: "DNF" })).toContain("chip--grey");
  });

  it("escapes the label", () => {
    expect(statusPill({ kind: "pit", label: "<script>" })).not.toContain("<script>");
  });
});
