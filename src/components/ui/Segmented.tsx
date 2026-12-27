import type { ReactNode } from "react";
import { cx } from "./cx";

/*
 * --- site-redesign --- A segmented control: a labelled group of aria-pressed buttons (one is on). Used for small
 * exclusive choices (speeds, layouts, frame rates). Every segment is a 32 px target, 44 px on touch screens.
 * --- plate-redesign --- One outlined box with a line between its cells; the chosen cell is filled with the ink.
 */
export interface SegmentedOption<T> {
  value: T;
  label: ReactNode;
  /** Accessible name when the label is not text. */
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
}

export default function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  size = "sm",
  className,
  disabled,
  mono = false,
}: {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  size?: "xs" | "sm";
  className?: string;
  disabled?: boolean;
  mono?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={cx("inline-flex items-stretch rounded-md border border-line-strong", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            type="button"
            key={String(o.value)}
            aria-pressed={on}
            aria-label={o.ariaLabel}
            title={o.title}
            disabled={disabled || o.disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              "inline-flex items-center justify-center border-l border-line-strong font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 first:rounded-l-[3px] first:border-l-0 last:rounded-r-[3px] disabled:cursor-not-allowed disabled:text-ink-3 [@media(pointer:coarse)]:min-h-11",
              // --- review fix (site-redesign) --- 32 px targets either way (44 px on touch); xs is the narrower one
              size === "xs" ? "h-8 min-w-8 px-1.5 text-xs" : "h-8 min-w-8 px-2.5 text-sm",
              mono && "num",
              on ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-1 hover:text-ink active:bg-surface-2",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
