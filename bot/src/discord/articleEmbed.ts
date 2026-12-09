import type { DiscordEmbed } from "./client";
import type { UnannouncedArticle } from "../queries/news";

const ACCENT = 0xe10600;

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** An embed rather than a bare link: the site sits behind Access, so Discord's unfurl would show the login page. */
export function articleEmbed(article: UnannouncedArticle, siteUrl: string): DiscordEmbed {
  return {
    title: article.headline,
    url: `${siteUrl.replace(/\/$/, "")}/news/${article.slug}`,
    description: article.standfirst ?? "",
    color: ACCENT,
    footer: { text: `${article.track_name} · ${DATE.format(article.race_date)}` },
  };
}
