import { describe, expect, it } from "vitest";
import { board, boardCutoff, boardHead, boardRow, type BoardRowProps } from "./board";

function props(over: Partial<BoardRowProps> = {}): BoardRowProps {
  return {
    kind: "race",
    final: false,
    position: "2",
    team: "FERRARI",
    driver: "Leclerc",
    driverTip: "#16 · Ferrari",
    status: null,
    gap: { text: "+1.234" },
    last: { text: "1:24.500" },
    best: { text: "1:23.900" },
    pits: { text: "1" },
    grid: { text: "▲2", tone: "up" },
    tyre: { compound: "soft", tip: "Soft · 3 laps" },
    ...over,
  };
}

const cells = (html: string) => [...html.matchAll(/board__(pos|driver|gap|best|last|pits|grid|tyre|status|up)(?![\w-])/g)].map((m) => m[1]);

describe("board", () => {
  it("names the elements its view updates", () => {
    const html = board({ id: "b", headId: "h", rowsId: "r" });
    expect(html).toContain('id="b" class="board"');
    expect(html).toContain('role="region" aria-label="Leaderboard" tabindex="0"');
    expect(html).toContain('id="h"');
    expect(html).toContain('id="r"');
  });

  it("lays the head out per session kind", () => {
    expect(cells(boardHead({ kind: "race", final: false, gapLabel: "INTERVAL" }))).toEqual(["pos", "gap", "last", "best", "pits", "grid", "tyre", "status"]);
    expect(cells(boardHead({ kind: "qualifying", final: false, gapLabel: "TO P1" }))).toEqual(["pos", "best", "gap", "last", "tyre", "status"]);
    expect(cells(boardHead({ kind: "race", final: true, gapLabel: "" }))).toEqual(["pos", "gap", "last", "best", "pits", "grid", "status"]);
    expect(cells(boardHead({ kind: "practice", final: true, gapLabel: "" }))).toEqual(["pos", "best", "gap", "status"]);
  });

  it("offers the gap switch only while live", () => {
    expect(boardHead({ kind: "race", final: false, gapLabel: "INTERVAL" })).toContain("data-gap-toggle");
    expect(boardHead({ kind: "race", final: true, gapLabel: "" })).not.toContain("data-gap-toggle");
  });

  it("renders a live race row with its tyre and tip", () => {
    const { className, html } = boardRow(props({ you: true, faded: "idle" }));
    expect(className).toBe("board__row board__row--idle board__row--you");
    expect(cells(html)).toEqual(["pos", "driver", "gap", "last", "best", "pits", "grid", "tyre", "status"]);
    expect(html).toContain("board__grid--up");
    expect(html).toContain('data-tip="#16 · Ferrari"');
    expect(html).toContain("tyre-button");
  });

  it("omits the tyre and tip in a classification row", () => {
    const { html } = boardRow(props({ final: true, driverTip: undefined, tyre: undefined }));
    expect(cells(html)).not.toContain("tyre");
    expect(html).not.toContain("data-tip");
  });

  it("tucks a qualifying status under the name for narrow screens", () => {
    const { html } = boardRow(props({ kind: "qualifying", status: { kind: "push", label: "PUSH" } }));
    expect(html).toContain("board__sub-status");
    expect(boardRow(props({ kind: "race", status: { kind: "pit", label: "PIT" } })).html).not.toContain("board__sub-status");
  });

  it("marks lap tones and gap modifiers", () => {
    const { html } = boardRow(props({ last: { text: "1:23.000", tone: "session-best" }, gap: { text: "LEADER", leader: true } }));
    expect(html).toContain("board__value--session-best");
    expect(html).toContain("board__gap--leader");
  });

  it("escapes driver names and tips", () => {
    const { html } = boardRow(props({ driver: "<script>", driverTip: '"><script>' }));
    expect(html).not.toContain("<script>");
  });

  it("renders the cutoff line", () => {
    expect(boardCutoff(10)).toEqual({ className: "board__row board__row--cutoff", html: "<span>CUTOFF — TOP 10 ADVANCE</span>" });
  });
});
