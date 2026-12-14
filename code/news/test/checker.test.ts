import { describe, expect, it } from "vitest";
import { checkDraft, dropFailingBlocks, leadFailed, mentionedDrivers, numbersIn, parseDraft, stripCitations, type Draft } from "../src/generate/checker";

const facts = [
  { id: "r.mads", text: "Mads_GT (Red Bull) P1 from P1 on the grid · 29 laps · winner · best lap 1:30.512 · 1 stop (medium to hard, lap 13)" },
  { id: "r.jonas", text: "Jonas_Slipstream (McLaren) P2 from P4 on the grid · +9.378s behind the winner · +2 places" },
  { id: "r.kasper", text: "Kasper_Racing (Mercedes) P6 from P3 on the grid" },
];
const roster = [
  { userId: 1, name: "Mads_GT" },
  { userId: 2, name: "Jonas_Slipstream" },
  { userId: 3, name: "Kasper_Racing" },
];
const filler = (n: number) => Array.from({ length: n }, () => "He kept the gap and held the position").join(". ") + ".";
const ctx = { facts, roster };

function draft(body: string, over: Partial<Draft> = {}): Draft {
  return { headline: "Mads wins and Jonas gains places", standfirst: "Mads_GT won from pole.", body, ...over };
}
const lead = "Mads_GT won from P1 on the grid, 9.378s clear? No: he won in 1:30.512 on his best lap. [[r.mads]]";

describe("parseDraft", () => {
  it("parses the HEADLINE/STANDFIRST/--- format", () => {
    const d = parseDraft("HEADLINE: A\nSTANDFIRST: B.\n---\nPara one.\n\nPara two.");
    expect(d).toEqual({ headline: "A", standfirst: "B.", body: "Para one.\n\nPara two." });
  });
  it("tolerates bold labels and think blocks", () => {
    const d = parseDraft("<think>hmm</think>**HEADLINE:** A\n**STANDFIRST:** B.\n---\nBody");
    expect(d?.headline).toBe("A");
  });
  it("rejects answers without the format", () => {
    expect(parseDraft("Just an article.")).toBeNull();
  });
});

describe("numbers", () => {
  it("maps ordinal and cardinal words to digits", () => {
    expect(numbersIn("He finished fifth after two places and a twelfth lap")).toEqual(expect.arrayContaining(["5", "2", "12"]));
    expect(numbersIn("the first one of a kind")).toEqual([]);
  });
  it("flags a number that is not in the cited facts", () => {
    const p = checkDraft(draft(`Mads_GT won from P1 and set 1:30.999. [[r.mads]]\n\nJonas_Slipstream and Kasper_Racing followed. [[r.jonas]]`), ctx);
    expect(p.some((x) => x.kind === "number" && x.message.includes("1:30.999"))).toBe(true);
  });
  it("flags a spelled-out position that the fact does not support", () => {
    const p = checkDraft(draft(`Kasper_Racing finished fifth. [[r.kasper]]\n\nMads_GT and Jonas_Slipstream. [[r.mads]]`), ctx);
    expect(p.some((x) => x.kind === "number" && x.message.includes('"5"'))).toBe(true);
  });
  it("accepts a number copied from the cited fact", () => {
    const p = checkDraft(draft(`Kasper_Racing finished sixth. [[r.kasper]]\n\nMads_GT and Jonas_Slipstream. [[r.mads]]`), ctx);
    expect(p.filter((x) => x.kind === "number")).toEqual([]);
  });
  it("does not count digits inside driver names", () => {
    const withDigits = { facts: [...facts, { id: "r.p", text: "Player 4 P5" }], roster: [...roster, { userId: 4, name: "Player 4" }] };
    const p = checkDraft(draft(`Player 4 finished P5. [[r.p]]\n\nMads_GT, Jonas_Slipstream, Kasper_Racing. [[r.mads]]`), withDigits);
    expect(p.filter((x) => x.kind === "number")).toEqual([]);
  });
  it("checks headline numbers against every fact", () => {
    const p = checkDraft(draft("Mads_GT. [[r.mads]]", { headline: "Mads wins by 42s" }), ctx);
    expect(p.some((x) => x.kind === "number" && x.message.includes("headline"))).toBe(true);
  });
});

describe("names, citations, shape, banned", () => {
  it("lists classified drivers that are never mentioned", () => {
    const p = checkDraft(draft("Mads_GT won. [[r.mads]]", { headline: "Mads wins" }), ctx);
    const name = p.find((x) => x.kind === "name");
    expect(name?.message).toContain("Jonas_Slipstream");
    expect(name?.message).toContain("Kasper_Racing");
  });
  it("accepts a unique short form", () => {
    expect(mentionedDrivers("Jonas was quick", roster)).toEqual([2]);
    expect(mentionedDrivers("Jonas was quick", [{ userId: 2, name: "Jonas_A" }, { userId: 5, name: "Jonas_B" }])).toEqual([]);
  });
  it("reports unknown and missing citations", () => {
    const p = checkDraft(draft("Mads_GT won. [[x.nope]]\n\nJonas_Slipstream and Kasper_Racing."), ctx);
    expect(p.some((x) => x.message.includes("x.nope"))).toBe(true);
    expect(p.some((x) => x.kind === "citation" && x.message.includes("cites no fact"))).toBe(true);
  });
  it("enforces word range, subheading count, headline and standfirst shape", () => {
    const body = ["## A", "## B", "## C", "## D", "## E", filler(5)].join("\n\n");
    const p = checkDraft(draft(body, { headline: "Too long. " + "x".repeat(90) + ".", standfirst: "One. Two three." }), ctx).map((x) => x.message).join("\n");
    expect(p).toMatch(/words; it must be/);
    expect(p).toMatch(/5 subheadings/);
    expect(p).toMatch(/headline is/);
    expect(p).toMatch(/full stop/);
    expect(p).toMatch(/single sentence/);
  });
  it("rejects tables, lists, links and emoji", () => {
    const p = checkDraft(draft("| a | b |\n\n- item\n\n[x](http://y.z)\n\nNice \u{1F3CE}"), ctx).map((x) => x.message).join("\n");
    for (const w of ["a table", "a list", "a link", "an emoji"]) expect(p).toContain(w);
  });
  it("flags banned and invented-cause phrasing but not driver names", () => {
    const p = checkDraft(draft("A masterclass in tyre wear, and the telemetry shows it. He was frustrated and delivered a brilliant performance."), ctx).map((x) => x.message).join("\n");
    for (const w of ["masterclass", "telemetry", "invented tyre or grip cause", "invented feeling", "delivered a ... performance"]) expect(p).toContain(w);
    const clean = checkDraft(draft("Data_Dan won. [[r.mads]]"), { facts, roster: [{ userId: 9, name: "Data_Dan" }] });
    expect(clean.some((x) => x.kind === "banned")).toBe(false);
  });
});

describe("dropFailingBlocks", () => {
  const body = `${lead.replace("9.378s clear? No: ", "")}\n\n## Midfield\n\nKasper_Racing finished 99th. [[r.kasper]]\n\n## Tail\n\nJonas_Slipstream was P2. [[r.jonas]]`;
  it("drops a failing non-lead paragraph and its orphaned heading", () => {
    const problems = checkDraft(draft(body), ctx);
    const out = dropFailingBlocks(body, problems);
    expect(out.dropped).toBe(1);
    expect(out.body).not.toContain("99th");
    expect(out.body).not.toContain("## Midfield");
    expect(out.body).toContain("## Tail");
  });
  it("reports a failing lead paragraph", () => {
    const bad = "Mads_GT won in 1:99.999. [[r.mads]]\n\nOther. [[r.jonas]]";
    expect(leadFailed(checkDraft(draft(bad), ctx), bad)).toBe(true);
    expect(leadFailed(checkDraft(draft(body), ctx), body)).toBe(false);
  });
});

describe("stripCitations", () => {
  it("removes citations and tidies spacing", () => {
    expect(stripCitations("He won. [[r.a]][[r.b]]\nNext [[r.c, r.d]] one .")).toBe("He won.\nNext one.");
  });
});

describe("sentence-level numbers", () => {
  it("flags a number in a sentence whose own citation lacks it", () => {
    const body = "Mads_GT won in 1:30.512. [[r.mads]] Jonas_Slipstream was +9.378s behind and gained 7 places. [[r.mads]][[r.jonas]]";
    const problems = checkDraft(draft(body), ctx);
    expect(problems.some((p) => p.message.includes('"7"'))).toBe(true);
  });
});
