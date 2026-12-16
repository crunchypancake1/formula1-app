import { describe, expect, it } from "vitest";
import { filterPills } from "./filterPills";

const OPTIONS = [
  { value: "all", label: "All" },
  { value: "stewarding", label: "Stewarding" },
];

describe("filterPills", () => {
  it("marks only the selected pill as on and pressed", () => {
    const html = filterPills({ options: OPTIONS, selected: "stewarding" });
    expect(html.match(/filter-pills__pill--on/g)).toHaveLength(1);
    expect(html).toContain('data-filter="stewarding" aria-pressed="true"');
    expect(html).toContain('data-filter="all" aria-pressed="false"');
  });

  it("escapes values and labels", () => {
    const html = filterPills({ options: [{ value: '"><script>', label: "<script>" }], selected: "" });
    expect(html).not.toContain("<script>");
  });
});
