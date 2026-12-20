import { describe, expect, it } from "vitest";
import { DASHBOARD_IDS, dashboardShell } from "./dashboardShell";

describe("dashboardShell", () => {
  it("provides an element for every id the dashboard updates", () => {
    const html = dashboardShell();
    for (const id of Object.values(DASHBOARD_IDS)) {
      expect(html.match(new RegExp(`id="${id}"`, "g")), id).toHaveLength(1);
    }
  });

  it("renders the sticky bar outside the page container", () => {
    const html = dashboardShell();
    expect(html.indexOf(`id="${DASHBOARD_IDS.sticky}"`)).toBeLessThan(html.indexOf('class="page"'));
  });

  it("starts with an unselected board the view will configure", () => {
    expect(dashboardShell()).toContain('class="board"');
  });
});
