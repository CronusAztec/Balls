"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LOCALE_OPTIONS, type Locale } from "@/i18n/routing";
import { useSwitchLocale } from "./useSwitchLocale"; // --- site-nav ---
import { IconCheck, IconChevronDown } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";

/*
 * Language switcher. --- site-redesign --- A quiet ghost button (globe, language name, chevron) that discloses the list of
 * languages – a disclosure (button + list of buttons), not an ARIA menu: the arrow keys move between them, Escape closes it
 * and returns to the button, tabbing out of it closes it. In the header's mobile sheet the languages are a plain row. The
 * page keeps its query string, its hash and its scroll position when the language changes (useSwitchLocale.ts).
 * --- plate-redesign --- In the bar it is the language's own name and a small arrow, plain words like its neighbours; the
 * list is a surface-1 sheet with the control border, radius 4 and no shadow, the current language in the ink with a tick.
 * In the phone's sheet the languages are one outlined box of three cells, the current one filled with the ink.
 */
export default function LanguageSwitcher({ isMobileMenu = false }: { isMobileMenu?: boolean }) {
  const locale = useLocale();
  const switchLocale = useSwitchLocale();
  const t = useTranslations("SiteRedesign");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    const current = Math.max(0, LOCALE_OPTIONS.findIndex((o) => o.code === locale));
    itemsRef.current[current]?.focus();
    return () => document.removeEventListener("mousedown", onClick);
  }, [open, locale]);

  const current = LOCALE_OPTIONS.find((o) => o.code === locale) || LOCALE_OPTIONS[0];

  const switchTo = (code: Locale) => {
    setOpen(false);
    if (code === locale) return;
    switchLocale(code);
  };

  const onMenuKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = itemsRef.current.filter(Boolean) as HTMLButtonElement[];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    }
  };

  if (isMobileMenu) {
    return (
      <div role="group" aria-label={t("lang.label")} className="space-y-2">
        <p className="type-small font-medium text-ink-3">{t("lang.label")}</p>
        <div className="grid grid-cols-3 rounded-md border border-line-strong">
          {LOCALE_OPTIONS.map((opt) => (
            <button
              type="button"
              key={opt.code}
              lang={opt.code}
              aria-pressed={locale === opt.code}
              onClick={() => switchTo(opt.code)}
              className={cx(
                "h-11 border-l border-line-strong text-md font-medium cursor-pointer transition-colors duration-150 first:rounded-l-[3px] first:border-l-0 last:rounded-r-[3px]",
                locale === opt.code ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-1 hover:text-ink active:bg-surface-2",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative"
      ref={ref}
      onBlur={(e) => {
        // Focus moving to another element outside closes it (a click elsewhere is handled by the mousedown listener).
        const next = e.relatedTarget as Node | null;
        if (next && !ref.current?.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${t("lang.label")}: ${current.label}`}
        className="inline-flex h-8 items-center gap-1.5 rounded-sm text-md text-ink-2 transition-colors duration-150 hover:text-ink aria-expanded:text-ink cursor-pointer [@media(pointer:coarse)]:h-11"
      >
        <span>{current.label}</span>
        <IconChevronDown size={14} className={cx("transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open && (
        <ul id={listId} aria-label={t("lang.label")} onKeyDown={onMenuKey} className="absolute right-0 top-full z-50 mt-4 min-w-40 rounded-md border border-line-strong bg-surface-1 p-1 animate-fadeIn">
          {LOCALE_OPTIONS.map((opt, i) => (
            <li key={opt.code}>
              <button
                type="button"
                ref={(el) => {
                  itemsRef.current[i] = el;
                }}
                lang={opt.code}
                aria-current={locale === opt.code ? "true" : undefined}
                onClick={() => switchTo(opt.code)}
                className={cx("flex h-9 w-full items-center gap-3 rounded-[3px] px-3 text-md cursor-pointer transition-colors duration-150", locale === opt.code ? "font-medium text-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink")}
              >
                <span>{opt.label}</span>
                {locale === opt.code && <IconCheck size={16} className="ml-auto" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
