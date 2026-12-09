import { describe, it, expect } from "vitest";
import { pointsFor } from "../src/league";

describe("pointsFor", () => {
  it("follows the league scale for the race", () => {
    expect([1, 2, 3, 10, 11, 18].map((p) => pointsFor("race", p, "FINISHED"))).toEqual([40, 33, 28, 12, 8, 1]);
  });

  it("scores nothing from 19th", () => {
    expect(pointsFor("race", 19, "FINISHED")).toBe(0);
  });

  it("scores nothing for a car that did not finish", () => {
    expect(pointsFor("race", 2, "DID_NOT_FINISH")).toBe(0);
    expect(pointsFor("race", 2, "DISQUALIFIED")).toBe(0);
  });

  it("counts a car still running when the session ended", () => {
    expect(pointsFor("race", 1, "ACTIVE")).toBe(40);
  });

  it("uses 8-1 for the sprint", () => {
    expect([1, 8, 9].map((p) => pointsFor("sprint", p, "FINISHED"))).toEqual([8, 1, 0]);
  });
});
