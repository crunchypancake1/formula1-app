import { escapeHtml } from "../../escape";
import { newsMeta } from "../newsMeta/newsMeta";

export interface NewsCardProps {
  slug: string;
  meta: string;
  headline: string;
  standfirst: string | null;
}

export function newsCard({ slug, meta, headline, standfirst }: NewsCardProps): string {
  return (
    `<li><a class="news-card" href="/news/${escapeHtml(slug)}">${newsMeta({ text: meta })}` +
    `<h2 class="news-card__headline">${escapeHtml(headline)}</h2><p class="news-card__standfirst">${escapeHtml(standfirst ?? "")}</p></a></li>`
  );
}
