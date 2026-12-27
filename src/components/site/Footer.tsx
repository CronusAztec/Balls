"use client";

import { createContext, useContext } from "react"; // --- not-found-languages ---
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LOCALE_OPTIONS } from "@/i18n/routing";
import { SITE_NAME } from "@/lib/site";
import { BUILD_COMMIT, BUILD_COMMIT_DATE, BUILD_VERSION, buildLabel } from "@/lib/buildInfo"; // --- build-identity ---
import { LEGAL_NAME, LEGAL_VAT_ID } from "@/lib/operator"; // --- build-identity --- the imprint line (empty until the owner sets NEXT_PUBLIC_LEGAL_NAME); --- legal-audit --- the VAT number after it
import { playOnArrivalClick } from "@/lib/playOnArrival"; // --- play-on-arrival ---
import { MODE_PAGES_PATH } from "@/lib/modePagePath"; // --- modes-index ---
import { useSwitchLocale } from "./useSwitchLocale"; // --- site-nav ---
import InstallAppButton from "@/components/site/InstallAppButton"; // --- pwa ---
import BrandMark from "./BrandMark"; // --- plate-redesign ---
import Kbd from "@/components/ui/Kbd";
import { useModifierKey } from "@/components/ui/useModifierKey";
import { cx } from "@/components/ui/cx";

/*
 * --- site-redesign --- The footer: columns of links (Language is this page in the other languages), then the foot line
 * with the keyboard shortcuts.
 * --- site-nav --- A language link keeps the page's query, hash and scroll position (useSwitchLocale.ts; its href is the
 * plain page, for a new tab and for a browser without scripts). The shortcut line lists only keys that work on the page
 * it is on: the studio's three in the studio, "/" for the mode search on the landing page, and nothing anywhere else. The
 * studio says so itself (`shortcuts="studio"`): a path prefix also matched a 404 under /simulator/, whose static HTML is
 * rendered for another path, so its client render differed and threw.
 * --- not-found-languages --- (Round two, C9) The static 404 page names the page its language links lead to
 * (LanguageLinksPath): its HTML is rendered for /404, so the path read here would be /404, which is no page in any language.
 * --- play-on-arrival --- (round three S2.2) The Product column's Studio link plays the studio's run as it opens, as the
 * header's Open the studio does (lib/playOnArrival.ts). Not inside the studio: it is open already, and the word would wait
 * there for a studio that never asks.
 * --- modes-index --- (round three S2.3) The footer lists All modes, the modes index (/modes/: every mode page, shelf by
 * shelf), so every page links to it, not only the mode pages. The landing page's See the modes keeps meaning the wall.
 * --- inline-links --- (round four S1.3) The shortcuts line is a group named Keyboard shortcuts: a plain paragraph may not carry
 * a name (axe: aria-prohibited-attr).
 * --- plate-redesign --- An ink rule, then the mark with the wordmark and one line about the site, and four groups of links:
 * Product (the studio, the modes index, the gallery, the Windows app, pricing, the TikTok guide), Project (about, press, the
 * changelog, feedback), Legal and Language. The Modes column, a link a shelf of the modes wall, is gone: the wall has its own
 * row of shelves, and the modes index is the Product group's second link, under the name the index gives itself. The foot line is the
 * copyright, the operator when one is set, and the version as a link to the changelog. The commit and its date are no
 * longer written in the footer, nor in a tooltip: the link carries them as data (data-build, data-commit,
 * data-commit-date) for a tool, and the changelog page, where the link leads, prints the build. No typeface is named here.
 */

/** --- not-found-languages --- The page the language links lead to, where the page says so (null: the page itself). */
export const LanguageLinksPath = createContext<string | null>(null);

export default function Footer({ shortcuts }: { shortcuts?: "studio" } = {}) {
  const t = useTranslations("Footer");
  const s = useTranslations("SiteRedesign");
  const gallery = useTranslations("Gallery"); // --- daily-gallery ---
  const desktop = useTranslations("DesktopLink"); // --- desktop-exe --- (a small namespace: every page hands it to the client)
  const locale = useLocale();
  const pathname = usePathname();
  const languagePath = useContext(LanguageLinksPath); // --- not-found-languages ---
  const mod = useModifierKey();
  const switchLocale = useSwitchLocale();
  const inStudio = shortcuts === "studio";
  const onLanding = pathname === "/";

  // --- plate-redesign --- four groups: the product, the project, the legal pages and the languages
  const product = [
    { href: "/simulator", label: s("nav.studio") },
    { href: MODE_PAGES_PATH, label: s("footer.allModes") } /* --- modes-index --- */,
    { href: "/gallery", label: gallery("navLabel") },
    { href: "/download", label: desktop("navLabel") } /* --- desktop-exe --- */,
    { href: "/pricing", label: t("pricing") } /* --- paywall-gate --- */,
    { href: "/tiktok-ball-videos", label: t("tiktok") },
  ];
  const project = [
    { href: "/about", label: t("about") },
    { href: "/press", label: t("press") } /* --- build-identity --- */,
    { href: "/changelog", label: t("changelog") } /* --- build-identity --- */,
    { href: "/feedback", label: t("feedback") },
  ];
  const legal = [
    { href: "/privacy", label: t("privacy") },
    { href: "/terms", label: t("terms") },
    { href: "/disclaimer", label: t("disclaimer") },
    { href: "/licences", label: t("licences") } /* --- legal-audit --- the third-party licences */,
  ];
  const linkClass = "text-md text-ink-2 decoration-1 underline-offset-[3px] transition-colors duration-150 hover:text-ink hover:underline [@media(pointer:coarse)]:py-1.5"; // --- perf-pass --- 17 px high links get a 29 px target on touch screens
  const groupClass = "type-small font-medium text-ink-3"; // --- plate-redesign --- a group's label: 13 px, the third ink, sentence case
  const lists: { title: string; links: { href: string; label: string }[] }[] = [
    { title: s("footer.project"), links: project },
    { title: s("footer.legal"), links: legal },
  ];

  return (
    <footer className="border-t border-ink bg-bg">
      <div className="site-container pb-12 pt-10">
        <div className="grid gap-x-6 gap-y-10 lg:grid-cols-[3fr_8fr]">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 rounded-sm text-[1.125rem] leading-none font-semibold tracking-[-0.015em] whitespace-nowrap text-ink">
              <BrandMark size={20} />
              <span>{SITE_NAME}</span>
            </Link>
            <p className="mt-3 max-w-[22em] text-md text-ink-2">{s("footer.line")}</p>
          </div>
          <nav aria-label={t("navLabel")} className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
            <div>
              <h2 className={groupClass}>{s("footer.product")}</h2>
              <ul className="mt-3 space-y-2">
                {product.map((l) =>
                  l.href === MODE_PAGES_PATH ? (
                    // --- modes-index --- (round three S2.3) the index of the mode pages, under the name the index gives itself
                    <li key={l.href}>
                      <Link href={MODE_PAGES_PATH} className={linkClass} data-testid="footer-all-modes">
                        {s("footer.allModes")}
                      </Link>
                    </li>
                  ) : (
                    <li key={l.href}>
                      <Link href={l.href} className={linkClass} onClick={l.href === "/simulator" && !inStudio ? (e) => playOnArrivalClick(e, "/simulator") : undefined /* --- play-on-arrival --- */}>
                        {l.label}
                      </Link>
                    </li>
                  ),
                )}
              </ul>
              {/* --- pwa --- only while the browser offers to install the site */}
              <InstallAppButton />
            </div>
            {lists.map((group) => (
              <div key={group.title}>
                <h2 className={groupClass}>{group.title}</h2>
                <ul className="mt-3 space-y-2">
                  {group.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className={linkClass}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div>
              <h2 className={groupClass}>{s("lang.label")}</h2>
              <ul className="mt-3 space-y-2">
                {LOCALE_OPTIONS.map((opt) => (
                  <li key={opt.code}>
                    <Link
                      href={languagePath ?? pathname /* --- not-found-languages --- */}
                      locale={opt.code}
                      lang={opt.code}
                      aria-current={opt.code === locale ? "true" : undefined}
                      className={cx(linkClass, opt.code === locale && "font-medium text-ink")}
                      onClick={(e) => {
                        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                        e.preventDefault();
                        if (opt.code !== locale) switchLocale(opt.code);
                      }}
                    >
                      {opt.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>
        <div className="mt-10 flex flex-col gap-3 type-small text-ink-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p>
              {/* --- review fix (site-static) --- the name, never a host: the copyright line names no URL */}
              © {new Date().getFullYear()} {SITE_NAME}
            </p>
            {/* --- build-identity --- who runs the site: nothing while NEXT_PUBLIC_LEGAL_NAME is empty */}
            {LEGAL_NAME && <p data-testid="footer-imprint">{t("operatedBy", { name: LEGAL_NAME })}</p>}
            {/* --- legal-audit --- the VAT number, when the owner set NEXT_PUBLIC_LEGAL_VAT_ID (EU law wants it on a site that sells) */}
            {LEGAL_NAME && LEGAL_VAT_ID && <p data-testid="footer-vat">{t("vatNumber", { vat: LEGAL_VAT_ID })}</p>}
            {/* --- build-identity --- the release this page was loaded from, in its own element (the © line stays as it is), a
                link to what changed. --- plate-redesign --- The visitor reads the version alone; the build (release, commit,
                commit day) and the full commit and its date ride on the link as data. /version.json says what is live. */}
            <p>
              <Link
                href="/changelog"
                data-testid="build-stamp"
                data-build={buildLabel()}
                data-commit={BUILD_COMMIT || undefined}
                data-commit-date={BUILD_COMMIT_DATE || undefined}
                className="num text-ink-2 underline decoration-line-strong decoration-1 underline-offset-[3px] transition-colors duration-150 hover:text-ink hover:decoration-ink"
              >
                {t("version", { version: BUILD_VERSION })}
              </Link>
            </p>
          </div>
          {inStudio && (
            <p role="group" className="hidden items-center gap-2 sm:flex" aria-label={t("shortcuts")}>
              <span>{t("shortcuts")}</span>
              <Kbd>Space</Kbd>
              <span>{t("pauseResume")}</span>
              <Kbd>R</Kbd>
              <span>{t("restart")}</span>
              <Kbd>{mod} K</Kbd>
              <span>{s("studio.search")}</span>
            </p>
          )}
          {onLanding && (
            <p role="group" className="hidden items-center gap-2 sm:flex" aria-label={t("shortcuts")}>
              <span>{t("shortcuts")}</span>
              <Kbd>/</Kbd>
              <span>{s("modesWall.search")}</span>
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
