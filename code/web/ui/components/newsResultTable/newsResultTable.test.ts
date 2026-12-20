import { describe, expect, it } from "vitest";
import { newsResultTable, type NewsResultRow } from "./newsResultTable";

const row: NewsResultRow = { position: "1", driver: "Leclerc", team: "FERRARI", grid: "2", time: "1:32:05.123", bestLap: "1:23.900", points: "25" };

describe("newsResultTable", () => {
  it("renders one row per result", () => {
    const html = newsResultTable({ rows: [row, { ...row, position: "2" }] });
    expect(html.match(/<tr>/g)).toHaveLength(3);
    expect(html).toContain("1:32:05.123");
  });

  it("wraps the table in a focusable, labelled scroll region and marks the team", () => {
    const html = newsResultTable({ rows: [row] });
    expect(html).toContain('<div class="news-result-table__scroll" role="region" aria-label="Race result" tabindex="0"><table');
    expect(html).toContain('<span class="news-result-table__team"> FERRARI</span>');
  });

  it("escapes every cell", () => {
    const html = newsResultTable({ rows: [{ position: "<script>", driver: "<script>", team: "<script>", grid: "<script>", time: "<script>", bestLap: "<script>", points: "<script>" }] });
    expect(html).not.toContain("<script>");
  });
});
