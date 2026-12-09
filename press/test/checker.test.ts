import { describe, it, expect } from "vitest";
import { checkDraft, parseDraft, stripCitations } from "../src/checker";

const facts = [
  { id: "f1", text: "Race P1: Mads, 1:30:15.234, started P3, gained 2 places, 40 points." },
  { id: "f2", text: "Race P2: Hans, +4.512s, started P1, 33 points." },
];

const draft = (body: string, headline = "Mads takes it", standfirst = "A tense finish.") => ({ headline, standfirst, body });

describe("parseDraft", () => {
  it("splits headline, standfirst and body", () => {
    const parsed = parseDraft("HEADLINE: Mads wins\nSTANDFIRST: A close one.\n---\nFirst.\n\nSecond.");
    expect(parsed).toEqual({ headline: "Mads wins", standfirst: "A close one.", body: "First.\n\nSecond." });
  });

  it("rejects an answer without the format", () => {
    expect(parseDraft("Just some prose")).toBeNull();
  });
});

describe("checkDraft", () => {
  it("accepts numbers that come from the cited facts", () => {
    expect(checkDraft(draft("Mads won by 4.512 seconds from third on the grid. [[f1]][[f2]]"), facts)).toEqual([]);
  });

  it("flags a number that is not in the cited facts", () => {
    const problems = checkDraft(draft("Mads led for 12 laps. [[f1]]"), facts);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('"12"');
  });

  it("flags a number that exists in another fact but is not cited here", () => {
    expect(checkDraft(draft("Hans was 4.512 behind. [[f1]]"), facts)).toHaveLength(1);
  });

  it("accepts comma separated citations", () => {
    expect(checkDraft(draft("Mads beat Hans by 4.512. [[f1, f2]]"), facts)).toEqual([]);
  });

  it("flags citations of facts that do not exist", () => {
    expect(checkDraft(draft("Mads won. [[f9]]"), facts)).toEqual(["Cites f9, which does not exist."]);
  });

  it("checks the headline against all facts", () => {
    expect(checkDraft(draft("Mads won. [[f1]]", "Mads wins by 40"), facts)).toEqual([]);
    expect(checkDraft(draft("Mads won. [[f1]]", "Mads wins by 99"), facts)).toHaveLength(1);
  });

  it("does not mistake a sentence's full stop for a decimal", () => {
    expect(checkDraft(draft("Mads started third on 3. Then won. [[f1]]"), facts)).toEqual([]);
  });
});

describe("stripCitations", () => {
  it("removes citations and the space before punctuation", () => {
    expect(stripCitations("Mads won [[f1]]. Hans was second [[f2]][[f1]].")).toBe("Mads won. Hans was second.");
  });
});
