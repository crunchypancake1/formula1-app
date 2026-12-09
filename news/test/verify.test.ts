import { describe, expect, it } from "vitest";
import { parseVerdict, removeSentences, sentencesOf } from "../src/generate/verify";

const body = "## Heading\n\nMads_GT won in 1:30.512. [[r.mads]] The lead was +9.378s. [[r.mads]][[l.gap]] He pitted because of contact. [[r.mads]]\n\nJonas finished P2. [[r.jonas]]";

describe("verify", () => {
  it("splits sentences and keeps their citations", () => {
    const s = sentencesOf(body);
    expect(s.map((x) => x.ids)).toEqual([["r.mads"], ["r.mads", "l.gap"], ["r.mads"], ["r.jonas"]]);
    expect(s[0].raw).toBe("Mads_GT won in 1:30.512. [[r.mads]]");
  });
  it("removes flagged sentences and empty paragraphs", () => {
    const s = sentencesOf(body);
    expect(removeSentences(body, s, [3])).toContain("+9.378s. [[r.mads]][[l.gap]]");
    expect(removeSentences(body, s, [3])).not.toContain("because of contact");
    expect(removeSentences(body, s, [4])).not.toContain("Jonas");
  });
  it("parses verdicts and ignores junk", () => {
    expect(parseVerdict('{"unsupported":[{"n":3,"why":"cause"},{"n":9,"why":"x"}]}', 4)).toEqual([{ n: 3, why: "cause" }]);
    expect(parseVerdict("nonsense", 4)).toEqual([]);
  });
});
