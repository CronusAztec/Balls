"use client";

import { createContext, useContext } from "react"; // --- not-found-languages ---
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LOCALE_OPTIONS } from "@/i18n/routing";
import { SITE_NAME } from "@/lib/site";
import { BUILD_COMMIT, BUILD_COMMIT_DATE, buildLabel } from "@/lib/buildInfo"; // --- build-identity ---
import { LEGAL_NAME, LEGAL_VAT_ID } from "@/lib/operator"; // --- build-identity --- the imprint line (empty until the owner sets NEXT_PUBLIC_LEGAL_NAME); --- legal-audit --- the VAT number after it
import { SHOW_SHELF_EVENT, modeShelves } from "@/lib/siteDesign";
import { playOnArrivalClick } from "@/lib/playOnArrival"; // --- play-on-arrival ---
import { MODE_PAGES_PATH } from "@/lib/modePagePath"; // --- modes-index ---
import { useSwitchLocale } from "./useSwitchLocale"; // --- site-nav ---
import InstallAppButton from "@/components/site/InstallAppButton"; // --- pwa ---
import Kbd from "@/components/ui/Kbd";
import { useModifierKey } from "@/components/ui/useModifierKey";
import { cx } from "@/components/ui/cx";

/*
 * --- site-redesign --- The footer: four columns – Product, Modes, Legal and Language (this page in the other languages) –
 * then the wordmark line with the keyboard shortcuts.
 * --- mode-shelves --- The Modes column has one link per shelf of the modes wall (lib/siteDesign.ts), and each opens the wall
 * on that shelf (/?family=battle#modes), not one mode of it. Clicked on the landing page itself, where the wall is already
 * mounted, the link asks the wall to show the shelf (SHOW_SHELF_EVENT) and the wall does it in place, unless the click
 * opens the link in a new tab.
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
 * --- modes-index --- (round three S2.3) The Modes column ends with All modes, the modes index (/modes/: every mode page,
 * shelf by shelf), so every page links to it, not only the mode pages. The landing page's See the modes keeps meaning the wall.
 * --- inline-links --- (round four S1.3) The shortcuts line is a group named Keyboard shortcuts: a plain paragraph may not carry
 * a name (axe: aria-prohibited-attr).
 */

/** --- not-found-languages --- The page the language links lead to, where the page says so (null: the page itself). */
export const LanguageLinksPath = createContext<string | null>(null);

const FAMILY_HEADINGS: Record<string, string> = { escape: "modesEscape", battle: "modesBattle", music: "modesMusic", loops: "modesLoops", smash: "modesSmash", journey: "modesJourney", lab: "modesLab" /* --- blueprint --- */ };

export default function Footer({ shortcuts }: { shortcuts?: "studio" } = {}) {
  const t = useTranslations("Footer");
  const s = useTranslations("SiteRedesign");
  const headings = useTranslations("Headings");
  const gallery = useTranslations("Gallery"); // --- daily-gallery ---
  const desktop = useTranslations("DesktopLink"); // --- desktop-exe --- (a small namespace: every page hands it to the client)
  const locale = useLocale();
  const pathname = usePathname();
  const languagePath = useContext(LanguageLinksPath); // --- not-found-languages ---
  const mod = useModifierKey();
  const switchLocale = useSwitchLocale();
  const inStudio = shortcuts === "studio";
  const onLanding = pathname === "/";

  const product = [
    { href: "/simulator", label: s("nav.studio") },
    { href: "/gallery", label: gallery("navLabel") },
    { href: "/download", label: desktop("navLabel") } /* --- desktop-exe --- */,
    { href: "/pricing", label: t("pricing") } /* --- paywall-gate --- */,
    { href: "/tiktok-ball-videos", label: t("tiktok") },
    { href: "/about", label: t("about") },
    { href: "/feedback", label: t("feedback") },
    { href: "/changelog", label: t("changelog") } /* --- build-identity --- */,
    { href: "/press", label: t("press") } /* --- build-identity --- */,
  ];
  const legal = [
    { href: "/privacy", label: t("privacy") },
    { href: "/terms", label: t("terms") },
    { href: "/disclaimer", label: t("disclaimer") },
    { href: "/licences", label: t("licences") } /* --- legal-audit --- the third-party licences */,
  ];
  const familyLabel = (id: string) => (FAMILY_HEADINGS[id] ? headings(FAMILY_HEADINGS[id]) : s.has(`families.${id}`) ? s(`families.${id}`) : id);
  const linkClass = "text-sm text-ink-2 transition-colors duration-150 hover:text-ink [@media(pointer:coarse)]:py-1.5"; // --- perf-pass --- 17 px high links get a 29 px target on touch screens
  // --- build-identity --- the stamp's tooltip: the full commit and its date (just the commit when no date is known, "local build" without git)
  const stampTip = BUILD_COMMIT ? (BUILD_COMMIT_DATE ? t("buildTip", { commit: BUILD_COMMIT, date: BUILD_COMMIT_DATE }) : BUILD_COMMIT) : t("buildTipDev");

  return (
    <footer className="border-t border-line bg-bg">
      <nav aria-label={t("navLabel")} className="site-container grid grid-cols-2 gap-x-6 gap-y-10 py-12 md:grid-cols-4">
        <div>
          <h2 className="eyebrow text-ink-3">{s("footer.product")}</h2>
          <ul className="mt-4 space-y-3">
            {product.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkClass} onClick={l.href === "/simulator" && !inStudio ? (e) => playOnArrivalClick(e, "/simulator") : undefined /* --- play-on-arrival --- */}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          {/* --- pwa --- only while the browser offers to install the site */}
          <InstallAppButton />
        </div>
        <div>
          <h2 className="eyebrow text-ink-3">{s("footer.modes")}</h2>
          <ul className="mt-4 space-y-3">
            {modeShelves().map((f) => (
              <li key={f.id}>
                <Link
                  href={`/?family=${f.id}#modes`}
                  className={linkClass}
                  onClick={(e) => {
                    // (a click that opens the link elsewhere, a new tab or a window, leaves this page's wall as it is)
                    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    // On the landing page the wall answers and shows the shelf itself: the page is not loaded again.
                    if (!window.dispatchEvent(new CustomEvent(SHOW_SHELF_EVENT, { detail: f.id, cancelable: true }))) e.preventDefault();
                  }}
                >
                  {familyLabel(f.id)}
                </Link>
                <span className="num ml-2 text-xs text-ink-3">{f.modes.length}</span>
              </li>
            ))}
            {/* --- modes-index --- (round three S2.3) the index of the mode pages, last */}
            <li>
              <Link href={MODE_PAGES_PATH} className={linkClass} data-testid="footer-all-modes">
                {s("footer.allModes")}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="eyebrow text-ink-3">{s("footer.legal")}</h2>
          <ul className="mt-4 space-y-3">
            {legal.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkClass}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="eyebrow text-ink-3">{s("lang.label")}</h2>
          <ul className="mt-4 space-y-3">
            {LOCALE_OPTIONS.map((opt) => (
              <li key={opt.code}>
                <Link
                  href={languagePath ?? pathname /* --- not-found-languages --- */}
                  locale={opt.code}
                  lang={opt.code}
                  aria-current={opt.code === locale ? "true" : undefined}
                  className={cx(linkClass, opt.code === locale && "text-ink")}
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
      <div className="border-t border-line">
        <div className="site-container flex flex-col gap-3 py-6 text-xs text-ink-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p>
              {/* --- review fix (site-static) --- the name, never a host: the copyright line names no URL */}
              © {new Date().getFullYear()} {SITE_NAME}
            </p>
            {/* --- build-identity --- who runs the site: nothing while NEXT_PUBLIC_LEGAL_NAME is empty */}
            {LEGAL_NAME && <p data-testid="footer-imprint">{t("operatedBy", { name: LEGAL_NAME })}</p>}
            {/* --- legal-audit --- the VAT number, when the owner set NEXT_PUBLIC_LEGAL_VAT_ID (EU law wants it on a site that sells) */}
            {LEGAL_NAME && LEGAL_VAT_ID && <p data-testid="footer-vat">{t("vatNumber", { vat: LEGAL_VAT_ID })}</p>}
            {/* --- build-identity --- the build this page was loaded from: release, commit, commit date. Its own element (the © line
                stays as it is), the full commit and date in the tooltip, a link to what changed. /version.json says what is live. */}
            <p>
              <Link
                href="/changelog"
                data-testid="build-stamp"
                title={stampTip}
                className="num transition-colors duration-150 hover:text-ink"
              >
                {buildLabel()}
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
