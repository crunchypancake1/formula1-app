import { describe, it, expect } from "vitest";
import { clean, review, textOf } from "../src/writer";
import { instanceId } from "../src/trigger";

const facts = [{ id: "f1", text: "Race P1: Mads, 40 points." }];

describe("textOf", () => {
  it("reads a plain response", () => {
    expect(textOf({ response: "hello" })).toBe("hello");
  });

  it("reads an OpenAI style response", () => {
    expect(textOf({ choices: [{ message: { content: "hello" } }] })).toBe("hello");
  });

  it("throws when there is no text", () => {
    expect(() => textOf({ response: "  " })).toThrow();
  });
});

describe("review", () => {
  it("reports a missing format as a problem", () => {
    expect(review("no format", facts).problems).toHaveLength(1);
  });

  it("passes a clean draft and strips citations for storage", () => {
    const checked = review("HEADLINE: Mads wins\nSTANDFIRST: Easy.\n---\nMads took 40 points. [[f1]]", facts);
    expect(checked.problems).toEqual([]);
    expect(clean(checked.draft!).body).toBe("Mads took 40 points.");
  });
});

describe("instanceId", () => {
  it("keeps only characters Workflows accepts", () => {
    expect(instanceId("abc/123 456")).toBe("weekend-abc-123-456");
  });

  it("is the same for the same weekend", () => {
    expect(instanceId("w1")).toBe(instanceId("w1"));
  });
});
