import { describe, it, expect } from "vitest";
import { articleEmbed } from "../../../worker/bot/discord/articleEmbed";

describe("articleEmbed", () => {
  it("links to the article on the site and carries the standfirst and race", () => {
    const embed = articleEmbed(
      {
        id: 1,
        slug: "2026-12-06-yas-marina",
        headline: "Mads holds on",
        standfirst: "A late charge falls short.",
        track_name: "Yas Marina",
        race_date: new Date("2026-12-06T19:00:00Z"),
      },
      "https://f1.example.com/"
    );
    expect(embed.url).toBe("https://f1.example.com/news/2026-12-06-yas-marina");
    expect(embed.title).toBe("Mads holds on");
    expect(embed.description).toBe("A late charge falls short.");
    expect(embed.footer.text).toBe("Yas Marina · 6 December 2026");
  });
});
