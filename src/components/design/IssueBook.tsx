import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { pagesRange } from "@/lib/data";
import { trExact } from "@/lib/i18n-field";
import type { ListedArticle } from "@/components/public/ArticleList";
import BookScroll from "@/components/fx/BookScroll";
import { coverColors } from "./IssueCover";

type Featured = { id: string; title: string; authors: string; abstract: string; section?: string } | null;

/**
 * The current issue as a large 3D book on the home page. The stage stays on screen while the reader
 * scrolls: the book comes forward, its cover swings open onto the endpaper and the contents, then
 * one page turns to a featured article and "in this issue". BookScroll drives it; the styles are in
 * globals.css ("3D book"). Every article is also listed in plain form right after the stage.
 */
export default async function IssueBook({ issueId, number, isSpecial, volumeLabel, issueText, dateText, journalTitle, topic, articles, featured, locale }: {
  issueId: string; number: number; isSpecial: boolean; volumeLabel: string; issueText: string; dateText: string;
  journalTitle: string; topic?: string; articles: ListedArticle[]; featured: Featured; locale: string;
}) {
  const t = await getTranslations();
  const [bg, fg] = coverColors(number, volumeLabel, isSpecial);
  const pid = "bk" + issueId.replace(/[^a-z0-9]/gi, "");
  const shown = articles.slice(0, 5);
  const pages = articles.reduce((n, a) => n + (a.first_page && a.last_page ? a.last_page - a.first_page + 1 : 0), 0);
  const authors = new Set(articles.flatMap((a) => a.authors.map((au) => au.name.trim().toLowerCase()))).size;
  const figures: [number, string][] = [[articles.length, t("x.bookNArticles")], ...(pages ? [[pages, t("x.bookNPages")] as [number, string]] : []), [authors, t("x.bookNAuthors")]];
  const num = isSpecial ? `S${number}` : String(number);
  const pattern = (id: string, stroke: string, opacity: number) => (
    <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <pattern id={id} width="44" height="44" patternUnits="userSpaceOnUse">
          <g fill="none" stroke={stroke} strokeWidth="0.9" opacity={opacity}>
            <rect x="12" y="12" width="20" height="20" />
            <rect x="12" y="12" width="20" height="20" transform="rotate(45 22 22)" />
            <path d="M0 22h6M38 22h6M22 0v6M22 38v6" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
  const head = (left: string, right: string) => (
    <p className="bk-head"><span>{left}</span><span>{right}</span></p>
  );

  return (
    <section data-story="frame" data-book-stage id="current" className="book-stage relative scroll-mt-0" aria-labelledby="book-title"
      style={{ "--bk-bg": bg, "--bk-fg": fg } as CSSProperties}>
      <BookScroll>
        <div className="book-sticky">
          {/* beside the closed book (on phones: above it); fades as the book opens */}
          <div className="book-intro">
            <p className="text-sm text-accent">{journalTitle}</p>
            <h2 id="book-title" className="mt-2 font-serif text-3xl font-light leading-[1.05] sm:text-4xl lg:mt-3 lg:text-5xl">{t("home.currentIssue")}</h2>
            <p className="mt-2 text-sm text-slate-600 lg:mt-4 lg:text-base">{issueText}<br />{dateText}</p>
            <p className="book-hint mt-4 text-sm text-slate-500 lg:mt-8">{t("x.bookHint")}</p>
          </div>

          <div className="book-scene">
            <div className="book3" data-book>
              {/* what the particle frame surrounds: the cover when closed, both pages when open */}
              <span className="book3-bounds" data-story-target aria-hidden="true" />
              <span className="book3-shadow" aria-hidden="true" />

              {/* right-hand page under everything: in this issue */}
              <div className="book3-page book3-under bk-paper">
                {head(t("x.bookInIssue"), num)}
                <dl className="bk-figures">
                  {figures.map(([n, label]) => (
                    <div key={label}><dt className="sr-only">{label}</dt><dd className="bk-figure">{n}</dd><dd className="bk-small">{label}</dd></div>
                  ))}
                </dl>
                <div className="bk-actions">
                  <Link href={`/issue/${issueId}`} className="btn-primary bk-btn">{t("home.viewIssue")}</Link>
                  <Link href="/dashboard/submit" className="btn-secondary bk-btn">{t("home.cta")}</Link>
                </div>
                <p className="bk-folio bk-folio-r">3</p>
              </div>

              {/* the one page that turns: contents, then (on its back) the featured article */}
              <div className="book3-leaf" style={{ "--k": 1 } as CSSProperties}>
                <div className="bk-face bk-front bk-paper">
                  {head(t("x.bookContents"), num)}
                  <ol className="bk-toc">
                    {shown.map((a, i) => {
                      const range = pagesRange(a.first_page, a.last_page);
                      return (
                        <li key={a.id}>
                          <span className="bk-toc-n">{i + 1}</span>
                          <span className="min-w-0 flex-1">
                            <Link href={`/article/${a.id}`} className="bk-toc-title">{trExact(a.title_i18n, locale) || a.title}</Link>
                            <span className="bk-small block truncate">{a.authors.map((au) => au.name).join(", ")}</span>
                          </span>
                          {range && <span className="bk-toc-p">{range}</span>}
                        </li>
                      );
                    })}
                  </ol>
                  {articles.length > shown.length && <p className="bk-small mt-3">{t("x.bookMore", { n: articles.length - shown.length })}</p>}
                  <p className="bk-folio bk-folio-r">1</p>
                </div>
                <div className="bk-face bk-back bk-paper">
                  {head(t("x.bookFeatured"), journalTitle)}
                  {featured ? (
                    <>
                      {featured.section && <p className="bk-small text-accent">{featured.section}</p>}
                      <Link href={`/article/${featured.id}`} className="bk-feat-title">{featured.title}</Link>
                      <p className="bk-small mt-2">{featured.authors}</p>
                      <p className="bk-abstract">{featured.abstract}</p>
                      <Link href={`/article/${featured.id}`} className="bk-link">{t("x.bookRead")}</Link>
                    </>
                  ) : <p className="bk-small">{t("issue.empty")}</p>}
                  <p className="bk-folio bk-folio-l">2</p>
                </div>
              </div>

              {/* the cover: front outside, endpaper with a bookplate inside */}
              <div className="book3-leaf book3-cover" style={{ "--k": 2 } as CSSProperties}>
                <div className="bk-face bk-front bk-cover">
                  {pattern(pid, fg, 0.38)}
                  <span className="absolute inset-0 bg-gradient-to-t from-[#050b22] via-[#050b22]/30 to-transparent" aria-hidden="true" />
                  <span className="bk-cover-rule" aria-hidden="true" />
                  {topic && <p className="bk-cover-topic">{topic}</p>}
                  <svg className="bk-cover-star" viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke={fg} strokeWidth="0.8">
                    <rect x="9" y="9" width="22" height="22" />
                    <rect x="9" y="9" width="22" height="22" transform="rotate(45 20 20)" />
                    <circle cx="20" cy="20" r="4.2" />
                  </svg>
                  <div className="bk-cover-foot">
                    <p className="bk-cover-num" style={{ color: fg }}>{num}</p>
                    <p className="bk-cover-meta">{volumeLabel}<br />{journalTitle}</p>
                  </div>
                  <span className="bk-shade" aria-hidden="true" />
                </div>
                <div className="bk-face bk-back bk-endpaper">
                  {pattern(pid + "e", fg, 0.5)}
                  <div className="bk-plate">
                    <p className="bk-small">{journalTitle}</p>
                    <p className="bk-plate-num">{num}</p>
                    <p className="bk-small">{issueText}</p>
                    <p className="bk-small">{dateText}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </BookScroll>
    </section>
  );
}
