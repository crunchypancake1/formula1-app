import { describe, expect, it } from "vitest";
import { trackStatus } from "./trackStatus";

describe("trackStatus", () => {
  it("announces the status in its variant", () => {
    const html = trackStatus({ kind: "sc", label: "SAFETY CAR" });
    expect(html).toContain("track-status--sc");
    expect(html).toContain('role="status"');
    expect(html).toContain("SAFETY CAR");
  });

  it("escapes the label", () => {
    expect(trackStatus({ kind: "red", label: "<script>" })).not.toContain("<script>");
  });
});
