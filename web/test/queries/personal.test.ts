import { describe, it, expect } from "vitest";
import { readPersonalDamage } from "../../worker/queries/personal";
import { carDamageRow } from "../fixtures";

describe("car damage NULLs", () => {
  it("keeps withheld wear as null rather than collapsing to 0", () => {
    const damage = carDamageRow({ tyres_wear_rl: null });
    expect(damage.tyres_wear_rl).toBeNull();
    expect(damage.tyres_wear_rr).not.toBeNull();
  });
});

describe("readPersonalDamage", () => {
  it("returns null when the driver's damage row is withheld or not yet seen", async () => {
    expect(await readPersonalDamage(async () => [])).toBeNull();
  });

  it("returns the row when one exists", async () => {
    const row = carDamageRow();
    expect(await readPersonalDamage(async () => [row])).toEqual(row);
  });
});
