"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "./cx";
import { scrollBehavior } from "@/lib/reducedMotion"; // --- studio-fit ---

/*
 * --- site-redesign --- A strip of section switches: the studio's rail (vertical, ≥ 1280 px) and its tab strip
 * (horizontal, below). Every item is a toggle button – aria-pressed and aria-expanded on the open ones, aria-controls on
 * the panel it fills – so it keeps the semantics (and the accessible names) of the panel's old section headers; a press
 * on the open item closes it again. Arrow keys move along the strip (both axes, it turns with the layout), Home / End
 * jump to its ends; one Tab stop for the whole strip (roving tabindex).
 *
 * --- review fix (site-redesign) --- The hover label of an icon-only strip (`tooltipClassName`) is drawn in a fixed layer on
 * <body> beside the button – on mouse hover and keyboard focus – so the strip's own scroll box (the rail scrolls vertically,
 * which clips it sideways too) cannot cut it off; every item also carries its label as a title.
 * --- studio-fit --- A pressed item that sits partly outside a strip that scrolls sideways (the studio's tab bar on a phone
 * and in the desk column) is scrolled to the strip's middle: the strip alone moves, never the page.
 * --- one-name --- (round two, C5) An item may carry a short label too: its label then holds both words, `data-label="full"`
 * and `data-label="short"`, and the strip's own stylesheet shows one of them (globals.css: the studio's tab strip shows the
 * short one where its labels are two short lines, "Arenas" for "Arenas & Split Screen"). The button keeps the full label as
 * its name (aria-label) and its title, so a screen reader and a hover read the whole name at every width. (C-g4 review) A short
 * label the same as the label is none: a language whose whole label fits the strip gives it as its short one.
 * --- plate-redesign --- The hover label is the tooltip of the design: the ink box with the ground's colour for its words,
 * 13 px, radius 4, no border and no shadow. How an item looks (a word with a 2 px ink line when it is the current one) is
 * the strip's own stylesheet.
 */
export interface TabStripItem {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Extra classes for this item (e.g. a separator before it). */
  className?: string;
  /** --- one-name --- A shorter label for where the strip's labels have little room (the strip's stylesheet picks it). */
  shortLabel?: string;
}

export default function TabStrip({
  items,
  active,
  onSelect,
  label,
  controls,
  className,
  itemClassName,
  labelClassName,
  tooltipClassName,
  orientation,
}: {
  items: readonly TabStripItem[];
  /** The open item – or items, where several can be open at once (the studio's rail). */
  active: string | readonly string[] | null;
  onSelect: (id: string) => void;
  label: string;
  /** The id of the panel the items fill. */
  controls?: string;
  className?: string;
  /** Classes of every item (layout per breakpoint); the pressed state is styled through aria-pressed. */
  itemClassName?: string;
  /** Classes of the text label (e.g. sr-only where the strip shows icons only). */
  labelClassName?: string;
  /** Classes of the hover label (shown where the text label is hidden); leave out for none. */
  tooltipClassName?: string;
  /** --- site-nav --- "vertical" where the strip stands as a column (the studio's rail on a wide screen): a toolbar is read as a row otherwise. */
  orientation?: "vertical";
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // The hover label: which item, and the button's right edge and middle in the viewport (it hides on any scroll or resize).
  const [tip, setTip] = useState<{ id: string; label: string; x: number; y: number } | null>(null);
  const showTip = (item: TabStripItem, el: HTMLElement) => {
    if (!tooltipClassName) return;
    const r = el.getBoundingClientRect();
    setTip({ id: item.id, label: item.label, x: r.right, y: r.top + r.height / 2 });
  };
  const hideTip = () => setTip(null);
  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [tip]);
  const isOn = (id: string) => (Array.isArray(active) ? active.includes(id) : id === active);
  const activeIndex = Math.max(0, items.findIndex((i) => isOn(i.id)));
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (index + 1) % items.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (index - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const el = refs.current[next];
    el?.focus();
    // (the browser scrolls to a focused item only when none of it shows: on a phone's bar it stood half or wholly past the edge)
    if (el) revealInStrip(el);
  };
  return (
    <div role="toolbar" aria-label={label} aria-orientation={orientation} className={className}>
      {items.map((item, index) => {
        const on = isOn(item.id);
        const short = item.shortLabel && item.shortLabel !== item.label ? item.shortLabel : null; // --- one-name --- (C-g4 review)
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            aria-pressed={on}
            aria-expanded={on}
            aria-controls={controls}
            tabIndex={index === activeIndex ? 0 : -1}
            onClick={(e) => {
              onSelect(item.id);
              revealInStrip(e.currentTarget);
            }}
            onKeyDown={(e) => onKeyDown(e, index)}
            onPointerEnter={(e) => e.pointerType !== "touch" && showTip(item, e.currentTarget)}
            onPointerLeave={hideTip}
            onFocus={(e) => focusVisible(e.currentTarget) && showTip(item, e.currentTarget)}
            onBlur={hideTip}
            title={item.label}
            aria-label={short ? item.label : undefined /* --- one-name --- the full label, whichever word shows */}
            data-section={item.id}
            className={cx("group/tab relative cursor-pointer", itemClassName, item.className)}
          >
            {item.icon}
            {short ? (
              <span className={labelClassName} /* --- one-name --- */>
                <span data-label="full">{item.label}</span>
                <span data-label="short">{short}</span>
              </span>
            ) : (
              <span className={labelClassName}>{item.label}</span>
            )}
          </button>
        );
      })}
      {tip &&
        tooltipClassName &&
        createPortal(
          <span
            aria-hidden="true"
            data-tab-tip={tip.id}
            className={cx("pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-sm font-normal text-bg animate-fadeIn", tooltipClassName)}
            style={{ left: tip.x + 8, top: tip.y }}
          >
            {tip.label}
          </span>,
          document.body,
        )}
    </div>
  );
}

/** --- studio-fit --- Scrolls the strip around `el` sideways so that `el` is in full view (in the middle), when it is not. */
function revealInStrip(el: HTMLElement): void {
  let box = el.parentElement;
  while (box && !(box.scrollWidth > box.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(box).overflowX))) box = box.parentElement;
  if (!box || box === document.body || box === document.documentElement) return;
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  // (the strip's right edge fades out: an item under the fade counts as hidden)
  if (r.left >= b.left && r.right <= b.right - 28) return;
  box.scrollBy({ left: r.left + r.width / 2 - (b.left + b.width / 2), behavior: scrollBehavior() });
}

/** Whether the element has keyboard focus (:focus-visible), so a click does not leave a label hanging. */
function focusVisible(el: Element): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true;
  }
}
