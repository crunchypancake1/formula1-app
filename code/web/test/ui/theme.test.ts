import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THEME_COLOR } from "../../ui/theme";

describe("theme", () => {
  it("keeps THEME_COLOR equal to the --bg token", () => {
    const tokens = readFileSync(new URL("../../ui/tokens.css", import.meta.url), "utf8");
    const bg = /--bg:\s*(#[0-9a-f]{3,8});/i.exec(tokens)?.[1];
    expect(bg).toBeDefined();
    expect(THEME_COLOR).toBe(bg);
  });
});
