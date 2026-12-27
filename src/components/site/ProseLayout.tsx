import type { ReactNode } from "react";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { cx } from "@/components/ui/cx";
import { LEGAL_LAST_UPDATED } from "@/lib/legalDates";

/*
 * --- site-redesign --- The reading pages (about, the TikTok guide, feedback, privacy, terms, disclaimer, download): the
 * header, then one 680 px column – the title and the lede over the text – and, on the legal pages from
 * 1280 px, a sticky table of contents in the left margin. The column's typography is `.prose-body` in globals.css.
 * --- guide-looks --- (round three S2.2) A page may end with a band of its own under the column (`after`: the TikTok guide's
 * row of looks). It is as wide as the page, so the column's container moves from <main> to a <div> around the column on
 * that page only: a page that passes none keeps its <main> exactly as it was.
 * --- plate-redesign --- The title is the page's one narrow title (type-d2), the lede its paragraph (type-lede), the text
 * 17 px with heads in the h3 step (`.prose-body`). The label over the title is no longer drawn: a page is named by its
 * title (`eyebrow` is still accepted, so the pages that pass one need no change). The contents rail stays in the left
 * margin from 1280 px, as plain words on a hairline. A `wide` page with contents (the changelog: a list, not prose)
 * keeps the page's whole column: the rail takes 212 px at its left and the list the rest.
 * (pages review) One head for every page: the title starts 40 px under the header on a phone, 56 px from 640 px and 64 px
 * from 1024 px, as on the pages with their own layout (modes, gallery, pricing, download), and the changelog's list
 * starts where a reading page's column does (212 px of rail and 48 px of gutter: 380 px at 1440).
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
  /** --- plate-redesign --- (pages review) what the entry belongs to (the changelog's product), as `data-toc-group`: a page's filter hides by it. */
  group?: string;
}

export default function ProseLayout({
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
  mainClassName,
}: {
  /** --- plate-redesign --- not drawn any more (the design has no label over a title); kept so its callers stand. */
  eyebrow?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  /** A small line under the lede (the legal pages' "Last updated"). */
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
  /** --- plate-redesign --- (pages review) classes for <main>: a rule that spans the contents rail and the text (the changelog's filter). */
  mainClassName?: string;
}) {
  const hasToc = !!toc && toc.length > 0;
  const column = (
    <div className={cx(hasToc && (width === "prose" ? "xl:grid xl:grid-cols-[minmax(0,1fr)_680px_minmax(0,1fr)] xl:gap-12" : "xl:grid xl:grid-cols-[212px_minmax(0,1fr)] xl:gap-12"))}>
      {hasToc && (
        <nav aria-label={tocLabel} className="hidden xl:block">
          <div className="sticky top-28 max-h-[calc(100vh-9rem)] max-w-[220px] overflow-y-auto pb-2">
            <p className="type-small font-medium text-ink-3">{tocLabel}</p>
            <ol className="mt-3 border-l border-line">
              {toc.map((entry) => (
                <li key={entry.id} data-toc-group={entry.group}>
                  <a href={`#${entry.id}`} className="-ml-px block border-l border-transparent py-1.5 pl-4 text-md leading-snug text-ink-2 transition-colors duration-150 hover:border-ink hover:text-ink">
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
          <h1 className="type-d2 text-ink">{title}</h1>
          {lede && <p className="type-lede mt-6 text-ink-2">{lede}</p>}
          {meta && <p className="num type-small mt-5 text-ink-3">{meta}</p>}
        </header>
        <div className={cx(plain ? "mt-10" : "prose-body mt-10")}>{children}</div>
      </article>
    </div>
  );
  return (
    <div className="min-h-screen bg-bg text-ink">
      <Navbar />
      {after ? (
        <main id="content" className={mainClassName} data-testid={testId}>
          <div className="site-container pb-12 pt-10 sm:pb-16 sm:pt-14 lg:pb-20 lg:pt-16">{column}</div>
          {after}
        </main>
      ) : (
        <main id="content" className={cx("site-container pb-12 pt-10 sm:pb-16 sm:pt-14 lg:pb-20 lg:pt-16", mainClassName)} data-testid={testId}>
          {column}
        </main>
      )}
      <Footer />
    </div>
  );
}
