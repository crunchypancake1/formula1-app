import { describe, expect, it } from "vitest";
import { feedList } from "./feedList";

describe("feedList", () => {
  it("wraps composed items in a list", () => {
    expect(feedList({ items: ["<li>a</li>", "<li>b</li>"] })).toBe('<ul class="feed-list"><li>a</li><li>b</li></ul>');
  });
});
