import { describe, expect, it } from "vitest";
import { requestBodies, textOf, usageOf } from "../src/generate/ai";
import { analyse, findBattles } from "../src/generate/analysis";
import { buildDossier } from "../src/generate/dossier";
import { gap, lapTime, pos, raceTime, signedPlaces } from "../src/generate/format";
import { parsePlan, validatePlan, type Plan } from "../src/generate/plan";
import { tidyHeadline, tidyStandfirst } from "../src/generate/pipeline";
import { rankStories } from "../src/generate/stories";
import { makeLapAt } from "../src/generate/data";
import { fixture, otherRaces } from "./fixture";

describe("format", () => {
  it("formats times, gaps and positions once", () => {
    expect(lapTime(90512)).toBe("1:30.512");
    expect(lapTime(60005)).toBe("1:00.005");
    expect(gap(9.3784)).toBe("+9.378s");
    expect(pos(5)).toBe("P5");
    expect(raceTime(2705.123)).toBe("45:05.123");
    expect(raceTime(3905.5)).toBe("1:05:05.500");
    expect(signedPlaces(-1)).toBe("-1 place");
  });
});

describe("dossier", () => {
  const data = fixture();
  const an = analyse(data);
  const d = buildDossier(data, an);
  const text = (id: string) => d.facts.find((f) => f.id === id)?.text ?? "";

  it("writes one-line result facts with formatted numbers", () => {
    expect(text("r.mads")).toContain("P1 from P1 on the grid");
    expect(text("r.mads")).toContain("best lap 1:30.512");
    expect(text("r.mads")).toContain("1 stop (medium to hard, lap 13)");
    expect(text("r.jonas")).toContain("+9.378s behind the winner");
    expect(text("r.jonas")).toContain("+2 places");
  });
  it("omits missing values instead of printing zero", () => {
    const sune = text("r.sune");
    expect(sune).toContain("did not finish after 12 laps");
    expect(sune).not.toMatch(/pts|behind the winner|0s of penalties/);
  });
  it("marks anonymous drivers and penalties", () => {
    expect(text("r.player")).toContain("(anonymous)");
    expect(text("r.latebrakelasse")).toContain("5s of penalties");
  });
  it("only has a season section with game points across races", () => {
    expect(d.facts.some((f) => f.id.startsWith("s.") && f.id !== "s.sprint")).toBe(false);
    const s = buildDossier(fixture({ season: [{ userId: 1, before: 10, after: 45 }, { userId: 2, before: 30, after: 38 }] }), an);
    expect(s.facts.find((f) => f.id === "s.lead")?.text).toContain("changed hands");
  });
  it("notes a derived classification", () => {
    const derived = fixture();
    derived.meta.source = "derived";
    expect(buildDossier(derived, an).facts.find((f) => f.id === "m.source")?.text).toContain("not the game's final classification");
  });
  it("stays compact and counts its characters", () => {
    expect(d.chars).toBe(d.lines.join("\n").length);
    expect(d.chars).toBeLessThan(9000);
    expect(d.lines[0]).toMatch(/^\[m\.race\] Yas Marina Circuit/);
  });
  it("derives milestones and lap-one movers", () => {
    expect(an.milestones.some((m) => m.key === "firstrace")).toBe(true);
    expect(text("l.lap1")).toContain("P");
  });
});

describe("battles and laps", () => {
  it("finds a run within 1.0s lasting three laps and who came out ahead", () => {
    const cum = { 1: [90, 180, 270, 360, 450, 540], 2: [90.4, 180.4, 270.4, 360.4, 450.4, 540.4] };
    const [b] = findBattles(cum);
    expect(b.laps).toBe(6);
    expect(b.a).toBe(1);
    expect(b.aheadAtEnd).toBe(1);
    expect(b.swapped).toBe(false);
  });
  it("ignores runs shorter than three laps", () => {
    expect(findBattles({ 1: [90, 180], 2: [90.2, 180.2] })).toEqual([]);
  });
  it("places events on laps from the leader's lap times", () => {
    const lapAt = makeLapAt(10, [90000, 91000, 92000]);
    expect(lapAt(10 + 45)).toBe(1);
    expect(lapAt(10 + 100)).toBe(2);
    expect(lapAt(5)).toBeNull();
    expect(lapAt(10 + 500)).toBeNull();
    expect(makeLapAt(null, [90000])(50)).toBeNull();
  });
});

describe("stories", () => {
  const data = fixture();
  const an = analyse(data);
  const d = buildDossier(data, an);
  const stories = rankStories(data, an, d);
  it("always includes the winner story and caps the list at 8, best first", () => {
    expect(stories.length).toBeLessThanOrEqual(8);
    expect(stories.some((s) => s.kind === "win")).toBe(true);
    expect(stories.map((s) => s.score)).toEqual([...stories.map((s) => s.score)].sort((a, b) => b - a));
  });
  it("only cites facts that exist", () => {
    const ids = new Set(d.facts.map((f) => f.id));
    for (const s of stories) for (const id of s.factIds) expect(ids.has(id)).toBe(true);
  });
  it("ranks a first win above everything", () => {
    const first = fixture({ history: [{ userId: 1, sessionUid: "a", startedAt: "2026-11-01T18:00:00Z", trackId: 9, position: 4, grid: 2, status: "FINISHED", points: null }, ...otherRaces] });
    const a2 = analyse(first);
    const top = rankStories(first, a2, buildDossier(first, a2))[0];
    expect(top.kind).toBe("firstWin");
  });
});

describe("plan", () => {
  const data = fixture();
  const d = buildDossier(data, analyse(data));
  const ids = new Set(d.facts.map((f) => f.id));
  it("parses fenced JSON", () => {
    const plan = parsePlan('Here you go:\n```json\n{"angle":"a","headline":"h","standfirst":"s","sections":[{"heading":null,"purpose":"p","factIds":["r.mads"]}]}\n```');
    expect(plan?.sections[0].factIds).toEqual(["r.mads"]);
    expect(parsePlan("no json")).toBeNull();
  });
  it("drops unknown fact ids and appends a roundup covering uncovered drivers", () => {
    const plan: Plan = { angle: "a", headline: "h", standfirst: "s", sections: [{ heading: null, purpose: "lead", factIds: ["r.mads", "[nope]", "x.y"] }, { heading: "Gone", purpose: "none", factIds: ["bogus"] }] };
    const out = validatePlan(plan, ids, d.roster);
    expect(out.sections.map((s) => s.factIds.includes("bogus"))).not.toContain(true);
    const last = out.sections[out.sections.length - 1];
    expect(last.heading).toBe("Around the field");
    expect(last.factIds).toContain("r.jonas");
    expect(last.factIds).not.toContain("r.mads");
  });
  it("extends an existing roundup instead of adding another", () => {
    const plan: Plan = { angle: "a", headline: "h", standfirst: "s", sections: [{ heading: null, purpose: "lead", factIds: ["r.mads"] }, { heading: "Around the field", purpose: "the rest", factIds: ["r.jonas"] }] };
    const out = validatePlan(plan, ids, d.roster);
    expect(out.sections).toHaveLength(2);
    expect(out.sections[1].factIds).toContain("r.kasper");
  });
});

describe("model shapes", () => {
  const req = { model: "@cf/openai/gpt-oss-120b", messages: [{ role: "user" as const, content: "hi" }], maxTokens: 100, effort: "low" as const };
  it("sends gpt-oss the Responses shape first and chat as fallback", () => {
    const [first, second] = requestBodies(req);
    expect(first).toMatchObject({ input: req.messages, reasoning: { effort: "low" }, max_output_tokens: 100 });
    expect(second).toHaveProperty("messages");
  });
  it("sends other models chat completions with structured output when asked", () => {
    const [chat, plain] = requestBodies({ ...req, model: "@cf/zai-org/glm-5.2", jsonSchema: { type: "object" } });
    expect(chat).toMatchObject({ messages: req.messages, max_tokens: 100, response_format: { type: "json_schema" } });
    expect(plain).not.toHaveProperty("response_format");
  });
  it("reads text from legacy, chat and Responses answers", () => {
    expect(textOf({ response: "a" })).toBe("a");
    expect(textOf({ choices: [{ message: { content: "b" } }] })).toBe("b");
    expect(textOf({ output: [{ type: "reasoning", content: [{ text: "think" }] }, { type: "message", content: [{ type: "output_text", text: "c" }] }] })).toBe("c");
    expect(textOf({ response: { a: 1 } })).toBe('{"a":1}');
    expect(() => textOf({})).toThrow();
  });
  it("reads usage from either naming", () => {
    expect(usageOf({ usage: { prompt_tokens: 5, completion_tokens: 7 } })).toEqual({ calls: 1, inputTokens: 5, outputTokens: 7 });
    expect(usageOf({ usage: { input_tokens: 2, output_tokens: 3 } })).toEqual({ calls: 1, inputTokens: 2, outputTokens: 3 });
    expect(usageOf({})).toEqual({ calls: 1, inputTokens: 0, outputTokens: 0 });
  });
});

describe("headline and standfirst tidying", () => {
  it("strips a trailing full stop and falls back to the plan when too long", () => {
    expect(tidyHeadline("Wren wins.", "x")).toBe("Wren wins");
    expect(tidyHeadline("y".repeat(95), "Plan headline")).toBe("Plan headline");
  });
  it("keeps a single short sentence and trims a long one", () => {
    expect(tidyStandfirst("One sentence here.", "")).toBe("One sentence here.");
    expect(tidyStandfirst("Short. Another.", "")).toBe("Short.");
  });
});
