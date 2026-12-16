import { describe, expect, it } from "vitest";
import { statGrid } from "./statGrid";

describe("statGrid", () => {
  it("lays composed stats out in a grid", () => {
    expect(statGrid({ stats: ["<div>a</div>", "<div>b</div>"] })).toBe('<div class="stat-grid"><div>a</div><div>b</div></div>');
  });
});
