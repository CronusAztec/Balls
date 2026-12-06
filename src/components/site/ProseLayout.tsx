import type { ReactNode } from "react";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { cx } from "@/components/ui/cx";
import { LEGAL_LAST_UPDATED } from "@/lib/legalDates";

/*
 * --- site-redesign --- The reading pages (about, the TikTok guide, feedback, privacy, terms, disclaimer, download): the
 * header, then one 680 px column – an eyebrow, the title and the lede over the text – and, on the legal pages from
 * 1280 px, a sticky table of contents in the left margin. The column's typography is `.prose-body` in globals.css.
 * --- guide-looks --- (round three S2.2) A page may end with a band of its own under the column (`after`: the TikTok guide's
 * row of looks). It is as wide as the page, so the column's container moves from <main> to a <div> around the column on
 * that page only: a page that passes none keeps its <main> exactly as it was.
 */

// (the constant lives in src/lib/legalDates.ts so the sitemap can read it without this layout; re-exported for the pages)
export { LEGAL_LAST_UPDATED };

/** LEGAL_LAST_UPDATED as a long date in the page's language. */
export function legalDate(locale: string): string {
  return new Date(LEGAL_LAST_UPDATED + "T00:00:00Z").toLocaleDateString(locale === "pl" ? "pl-PL" : locale === "es" ? "es-ES" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export interface TocEntry {
  id: string;
  label: string;
}

export default function ProseLayout({
  eyebrow,
  title,
  lede,
  meta,
  toc,
  tocLabel,
  plain = false,
  width = "prose",
  children,
  after,
  testId,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  /** A small mono line under the lede (the legal pages' "Last updated"). */
  meta?: ReactNode;
  /** The sections to list in the margin (from 1280 px); their ids are the sections' ids. */
  toc?: TocEntry[];
  tocLabel?: string;
  /** Children without the prose typography (a form, cards). */
  plain?: boolean;
  /** "prose": the 680 px reading column; "wide": the 1200 px container (cards, the download page). */
  width?: "prose" | "wide";
  children: ReactNode;
  /** --- guide-looks --- A band under the reading column, inside <main> and as wide as the page (it brings its own container). */
  after?: ReactNode;
  testId?: string;
}) {
  const hasToc = !!toc && toc.length > 0;
  const column = (
    <div className={cx(hasToc && "xl:grid xl:grid-cols-[minmax(0,1fr)_680px_minmax(0,1fr)] xl:gap-12")}>
      {hasToc && (
        <nav aria-label={tocLabel} className="hidden xl:block">
          <div className="sticky top-24 max-h-[calc(100vh-8rem)] max-w-[220px] overflow-y-auto">
            <p className="eyebrow text-ink-3">{tocLabel}</p>
            <ol className="mt-4 space-y-1 border-l border-line">
              {toc.map((entry) => (
                <li key={entry.id}>
                  <a href={`#${entry.id}`} className="-ml-px block border-l border-transparent py-1 pl-4 text-sm text-ink-2 transition-colors duration-150 hover:border-ink-3 hover:text-ink">
                    {entry.label}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>
      )}
      <article className={cx(width === "prose" ? "prose-column" : "w-full", "mx-auto")}>
        <header className={cx("border-b border-line pb-8", width === "wide" && "max-w-[680px] border-b-0 pb-0")}>
          {eyebrow && <p className="eyebrow text-ink-3">{eyebrow}</p>}
          <h1 className={cx("text-2xl font-bold text-ink lg:text-3xl", !!eyebrow && "mt-3")}>{title}</h1>
          {lede && <p className="mt-4 text-lg leading-relaxed text-ink-2">{lede}</p>}
          {meta && <p className="num mt-4 text-xs text-ink-3">{meta}</p>}
        </header>
        <div className={cx(plain ? "mt-10" : "prose-body mt-8")}>{children}</div>
      </article>
    </div>
  );
  return (
    <div className="min-h-screen bg-bg text-ink">
      <Navbar />
      {after ? (
        <main id="content" data-testid={testId}>
          <div className="site-container py-12 sm:py-16 lg:py-20">{column}</div>
          {after}
        </main>
      ) : (
        <main id="content" className="site-container py-12 sm:py-16 lg:py-20" data-testid={testId}>
          {column}
        </main>
      )}
      <Footer />
    </div>
  );
}
