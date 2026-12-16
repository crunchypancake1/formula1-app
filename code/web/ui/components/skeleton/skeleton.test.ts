import { describe, expect, it } from "vitest";
import { skeleton } from "./skeleton";

describe("skeleton", () => {
  it("draws the requested number of placeholder rows inside a panel", () => {
    const html = skeleton({ rows: 4 });
    expect(html.match(/skeleton__row/g)).toHaveLength(4);
    expect(html).toContain('<section class="panel">');
  });
});
