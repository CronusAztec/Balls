"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname, useWarmUp } from "@/i18n/navigation";
import { SITE_NAME } from "@/lib/site";
import { hearHistorySteps, pageBefore, visitPage } from "@/lib/siteTrail"; // --- site-nav --- (--- back-arrow --- hearHistorySteps)
import LanguageSwitcher from "./LanguageSwitcher";
import BrandMark from "./BrandMark"; // --- plate-redesign ---
import { buttonClass } from "@/components/ui/Button";
import IconButton from "@/components/ui/IconButton";
import { IconArrowLeft, IconArrowRight, IconClose, IconMenu } from "@/components/ui/icons";
import { MODE_PAGES_PATH } from "@/lib/modePagePath"; // --- plate-redesign ---
import { useAccountHint } from "@/lib/account/hint"; // --- user-accounts ---
import { cx } from "@/components/ui/cx";
import { playOnArrivalClick } from "@/lib/playOnArrival"; // --- play-on-arrival --- (C-g3 review) Open the studio plays, as the hero's does
import { pendingClick } from "@/lib/linkPending"; // --- link-pending ---

/*
 * --- site-redesign --- The header of every page: a bar with the wordmark, the destinations, the language switcher
 * and the way into the studio, "Open the studio". On the studio itself the action is left out and a compact back link
 * leads back to the modes – the studio's own strip sits on its stage. Below 1024 px the links and the switcher move into
 * a sheet under the bar, behind the menu button: a disclosure that is inert while closed (out of the tab order and the
 * accessibility tree), right after its button in the tab order, and closed again by Escape.
 * --- site-nav --- The destinations are Modes (the wall of the landing page, one tap from every page), Gallery, the
 * Windows app, Pricing and About. The studio has one link in the bar, and the sheet has its own. The full bar starts at
 * 1024 px: between 768 and 1023 px its links wrapped and squeezed the wordmark to "J…".
 * While the sheet is open the page behind it is inert and does not scroll, Escape closes it and the focus returns to the
 * menu button. The studio's back arrow goes back in the browser's history when the visitor came from another page of this
 * site (they return to the card or the place they left), else it is a link to the wall.
 * --- back-arrow --- (round two C1) Any page of the site, by a link: a mode page, the gallery and Pricing as well as the
 * landing page (the installed app has no browser Back, so this arrow is its only way back). A first page (a shared link, a
 * new tab, a reload) and a page the browser stepped back or forward to keep the link: the entry behind them may be another
 * site's.
 * --- play-on-arrival --- (C-g3 review) Open the studio plays the studio's run as it opens, as the hero's button of the same
 * words does (lib/playOnArrival.ts): a click on the site's own way into the studio.
 * --- link-pending --- (round four S1.3) A destination and Open the studio dim at the tap until their page arrives
 * (lib/linkPending.ts), through a capture handler of their own beside their clicks; the link to the page shown
 * (aria-current) is never marked.
 * --- plate-redesign --- The bar is 64 px high (56 px on a phone and in the studio: --site-header-h, globals.css) with a
 * hairline under it. Left: the mark (BrandMark.tsx, the only pigment in the chrome) and the wordmark, then Modes, Gallery,
 * the Windows app, Pricing and About as plain words; the page shown is in the ink with a 2 px ink line on the bar's foot.
 * Right: Account, the language and Open the studio as a text link with an arrow, so a page's own solid button stays the
 * only one. The Changelog left the bar and the sheet: the footer lists it at every width, and its version line links it.
 * Below 1024 px the bar is the mark, the wordmark and the menu button; the sheet has the destinations as ruled rows, the
 * languages and Open the studio, its one solid button. The same bar stands on the plate in the studio: every colour is
 * the ground's token.
 * The bar's words are as high as the bar, so their focus ring lies inside them (outside, its top edge was off the screen),
 * and 8 px of padding, taken out of the gaps, keep it clear of the word. Account is marked as the current page as the
 * others are. Modes is marked on the modes index and on every mode page too (PG1-3): the visitor is in that part of the site,
 * though the link leads to the wall, so it says aria-current="true" and not "page".
 */

// (the ring's offset is marked important: the page's own focus rule in globals.css stands outside the layers and would win)
// --- plate-redesign --- a word of the bar: the bar's height, the ink and a 2 px ink line on the bar's foot on its own page
const barLink = (current: boolean, className = "") =>
  cx(
    "relative h-full items-center px-2 text-md whitespace-nowrap -outline-offset-2! transition-colors duration-150",
    current ? "text-ink after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-ink" : "text-ink-2 hover:text-ink",
    className,
  );

export default function Navbar({ variant = "default" }: { variant?: "default" | "studio" }) {
  const t = useTranslations("SiteRedesign");
  const nav = useTranslations("Navbar");
  const gallery = useTranslations("Gallery"); // --- daily-gallery ---
  const desktop = useTranslations("DesktopLink"); // --- desktop-exe --- (a small namespace: every page hands it to the client)
  const pathname = usePathname();
  const signedInAs = useAccountHint(); // --- user-accounts --- the name of who is signed in (nothing until the page has read its storage)
  const [menuOpen, setMenuOpen] = useState(false);
  const studio = variant === "studio";
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // --- site-nav --- the open menu owns the screen: Escape closes it and the focus goes back to the menu button, the rest
  // of the page (everything beside the header) is inert and does not scroll under the sheet, and a window widened to the
  // full bar's width closes it (the sheet is hidden there, and a page left inert would be dead)
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenuOpen(false);
      toggleRef.current?.focus();
    };
    const header = headerRef.current;
    const behind = Array.from(header?.parentElement?.children ?? []).filter((el) => el !== header && el.tagName !== "SCRIPT" && !el.hasAttribute("inert"));
    for (const el of behind) el.setAttribute("inert", "");
    const root = document.documentElement;
    const before = { overflow: root.style.overflow, paddingRight: root.style.paddingRight };
    const scrollbar = window.innerWidth - root.clientWidth;
    // (on the root element alone: with the body locked as well, focusing a control of the sticky header scrolls the page to its top)
    root.style.overflow = "hidden";
    // (a desktop window loses its scrollbar with the scroll: its width is kept, so the bar does not jump)
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => {
      if (wide.matches) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
      for (const el of behind) el.removeAttribute("inert");
      root.style.overflow = before.overflow;
      root.style.paddingRight = before.paddingRight;
    };
  }, [menuOpen]);

  // --- site-nav --- every page's header says which page is shown, so the studio's back arrow knows where the visitor came from
  // (--- back-arrow --- and at which address: one the browser stepped to through its history has no known page before it)
  useEffect(() => visitPage(pathname, window.location.pathname), [pathname]);
  // --- back-arrow --- (round two C1) and the steps the browser takes through its history (one listener for the document)
  useEffect(() => hearHistorySteps(window), []);
  /** The studio's back arrow: back in history to the page of this site the visitor came from; any other click follows the link. */
  const goBack = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || pageBefore() === null) return;
    e.preventDefault();
    window.history.back();
  };

  const warm = useWarmUp("/simulator"); // --- link-warm-up --- the studio is loaded when a visitor shows intent, not in the background
  // --- plate-redesign --- five destinations at every width of the full bar (the Changelog is the footer's)
  const links: { href: string; label: string; track: string | null }[] = [
    { href: "/#modes", label: t("footer.modes"), track: null },
    { href: "/gallery", label: gallery("navLabel"), track: "nav_gallery" },
    { href: "/download", label: desktop("navLabel"), track: "nav_download" } /* --- desktop-exe --- */,
    { href: "/pricing", label: nav("pricing"), track: "nav_pricing" } /* --- paywall-gate --- */,
    { href: "/about", label: t("nav.about"), track: null },
  ];
  /** On the landing page the wall is on the page: a plain "#modes", so the browser scrolls there and loads nothing. */
  const onLanding = pathname === "/";
  // --- analytics --- the links that lead to a conversion step are counted by the one delegated click listener (lib/analytics/track.ts)
  const tracked = (id: string | null) => (id ? { "data-track": "cta_click", "data-track-id": id } : {});
  const isCurrent = (href: string) => !href.includes("#") && (pathname === href || pathname.startsWith(`${href}/`));
  /** (PG1-3) What a destination says of itself: this page, the part of the site this page is in, or nothing. */
  const currentOf = (href: string): "page" | "true" | undefined => (isCurrent(href) ? "page" : href === "/#modes" && (pathname === MODE_PAGES_PATH || pathname.startsWith(`${MODE_PAGES_PATH}/`)) ? "true" : undefined);
  const accountLabel = signedInAs ?? nav("account"); // --- user-accounts ---

  // --- plate-redesign --- a row of the phone's sheet: a word on a hairline, 48 px high
  const rowClass = (current: boolean) => cx("flex h-12 items-center border-b border-line text-base", current ? "font-semibold text-ink" : "text-ink-2 hover:text-ink");

  return (
    <header ref={headerRef} className={cx("sticky top-0 z-40 border-b border-line bg-bg", studio ? "h-14" : "h-[var(--site-header-h)]")}>
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-ink focus:px-3 focus:py-1.5 focus:text-md focus:font-medium focus:text-bg">
        {t("nav.skip")}
      </a>
      <div className={cx("flex h-full items-center gap-3", studio ? "px-3 sm:gap-6 sm:px-4" : "site-container lg:gap-9")}>
        <div className="flex shrink-0 items-center gap-1">
          {studio && (
            <Link href="/#modes" onClick={goBack} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-2 transition-colors duration-150 hover:bg-surface-1 hover:text-ink active:bg-surface-2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11" title={nav("back")}>
              <IconArrowLeft size={18} />
              {/* the old header's Back link, by name: the arrow is the label for the eye */}
              <span className="sr-only">{nav("back")}</span>
            </Link>
          )}
          {/* --- site-nav --- the wordmark keeps its width at every screen size (it used to end in an ellipsis under 390 px) */}
          <Link href="/" data-testid="site-logo" className="inline-flex shrink-0 items-center gap-2.5 rounded-md text-[1.125rem] leading-none font-semibold tracking-[-0.015em] whitespace-nowrap text-ink" title={studio ? undefined : nav("goHome")}>
            <BrandMark />
            <span>{SITE_NAME}</span>
          </Link>
        </div>

        <nav aria-label={t("nav.primary")} className="-mx-2 hidden h-full shrink-0 items-center gap-2.5 lg:flex">
          {links.map((link) => {
            const current = currentOf(link.href);
            const className = barLink(!!current, "inline-flex");
            return link.href === "/#modes" && onLanding ? (
              <a key={link.href} href="#modes" className={className}>
                {link.label}
              </a>
            ) : (
              <Link key={link.href} href={link.href} aria-current={current} onClickCapture={pendingClick} {...tracked(link.track)} className={className}>
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex h-full min-w-0 items-center gap-2 lg:gap-6">
          {/* --- user-accounts --- the account: its name once signed in, "Account" before */}
          <Link
            href="/account"
            aria-current={isCurrent("/account") ? "page" : undefined}
            title={nav("account")}
            data-testid="navbar-account"
            data-signed-in={signedInAs ? "1" : "0"}
            className={barLink(isCurrent("/account"), "-mx-2 hidden min-w-0 max-w-[11rem] lg:inline-flex")}
          >
            <span className="truncate">{accountLabel}</span>
          </Link>
          <div className="hidden shrink-0 lg:block">
            <LanguageSwitcher />
          </div>
          {/* --- plate-redesign --- a text link with an arrow, in the full bar only: the solid button is the page's own */}
          {!studio && (
            <Link href="/simulator" onClick={(e) => playOnArrivalClick(e, "/simulator")} className="hidden h-8 shrink-0 items-center gap-2 rounded-sm text-md font-medium whitespace-nowrap text-ink decoration-1 underline-offset-4 hover:underline lg:inline-flex [@media(pointer:coarse)]:h-11" {...tracked("nav_cta")} {...warm} onClickCapture={pendingClick}>
              {t("nav.openStudio")}
              <IconArrowRight size={16} />
            </Link>
          )}
          <IconButton
            ref={toggleRef}
            className="-mr-2 lg:hidden"
            label={menuOpen ? nav("closeMenu") : nav("openMenu")}
            icon={menuOpen ? <IconClose /> : <IconMenu />}
            tooltip="none"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((v) => !v)}
          />
          <div
            ref={menuRef}
            id={menuId}
            data-testid="mobile-menu"
            inert={!menuOpen}
            className={cx(
              "fixed inset-x-0 bottom-0 z-40 flex flex-col gap-8 overflow-y-auto overscroll-contain bg-bg px-4 pb-6 pt-2 transition-[opacity,transform] duration-200 ease-out sm:px-6 lg:hidden",
              studio ? "top-14" : "top-[var(--site-header-h)]",
              menuOpen ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0",
            )}
          >
            <nav aria-label={t("nav.primary")} className="flex flex-col">
              {links.map((link) => {
                const className = rowClass(!!currentOf(link.href));
                return link.href === "/#modes" && onLanding ? (
                  <a key={link.href} href="#modes" onClick={() => setMenuOpen(false)} className={className}>
                    {link.label}
                  </a>
                ) : (
                  <Link key={link.href} href={link.href} aria-current={currentOf(link.href)} onClick={() => setMenuOpen(false)} onClickCapture={pendingClick} {...tracked(link.track)} className={className}>
                    {link.label}
                  </Link>
                );
              })}
              {/* --- user-accounts --- */}
              <Link href="/account" aria-current={isCurrent("/account") ? "page" : undefined} onClick={() => setMenuOpen(false)} className={rowClass(isCurrent("/account"))}>
                <span className="truncate">{accountLabel}</span>
              </Link>
            </nav>
            <LanguageSwitcher isMobileMenu />
            {!studio && (
              <Link href="/simulator" onClick={(e) => { setMenuOpen(false); playOnArrivalClick(e, "/simulator"); }} className={buttonClass({ variant: "primary", size: "md", block: true })} {...tracked("nav_cta")} {...warm} onClickCapture={pendingClick}>
                {t("nav.openStudio")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
