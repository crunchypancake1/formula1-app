import { escapeHtml } from "../../escape";
import { newsMeta } from "../newsMeta/newsMeta";

export interface NewsArticleProps {
  meta: string;
  headline: string;
  standfirst: string | null;
  bodyHtml: string;
}

export function newsArticle({ meta, headline, standfirst, bodyHtml }: NewsArticleProps): string {
  return (
    `<article class="news-article">${newsMeta({ text: meta })}` +
    `<h1 class="news-article__headline">${escapeHtml(headline)}</h1>` +
    `<p class="news-article__standfirst">${escapeHtml(standfirst ?? "")}</p>` +
    `<div class="news-article__body">${bodyHtml}</div></article>`
  );
}
