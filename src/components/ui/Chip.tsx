import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/**
 * --- site-redesign --- A filter chip: a pressed / not pressed toggle in a row of filters (the mode families).
 * --- plate-redesign --- A small outlined toggle, 28 px (44 px on touch), radius 4, filled with the ink when on. For
 * filters only: there are no badges, a "New" or a "Pro" is a word in a sentence.
 */
export default function Chip({ pressed, children, className, count, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { pressed: boolean; children: ReactNode; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cx(
        "inline-flex h-7 items-center gap-2 rounded-md border px-2.5 text-sm font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 [@media(pointer:coarse)]:min-h-11",
        pressed ? "border-ink bg-ink text-bg" : "border-line-strong text-ink-2 hover:border-ink hover:text-ink",
        className,
      )}
      {...rest}
    >
      {children}
      {count !== undefined && <span className={cx("num text-xs", pressed ? "text-bg/75" : "text-ink-3")}>{count}</span>}
    </button>
  );
}
