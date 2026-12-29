import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";

/*
 * --- plate-redesign --- A form field on a page (the feedback form, the account page): the label in the ink at 15 px, a
 * 44 px outline with 16 px text (so a phone does not zoom into it), and one plain sentence under it. The studio's panels keep
 * the denser field of components/ui/Field.tsx. The classes are written whole here, not added to that field's: two heights on
 * one element would leave the choice to the stylesheet's order.
 * A refused field says so itself: `error` is the one plain sentence under it, in the hint's place, the caller spreads
 * fieldError() on the control (aria-invalid, which draws the danger border, and the sentence as its description), and
 * focusField() takes the visitor there with the sentence in view.
 */

const control = "w-full rounded-md border border-line-strong bg-transparent text-base text-ink placeholder:text-ink-3 transition-colors duration-150 hover:border-ink focus:border-ink aria-invalid:border-danger";
export const pageInputClass = cx(control, "h-11 px-3.5 disabled:cursor-not-allowed disabled:border-line disabled:text-ink-3");
export const pageTextareaClass = cx(control, "resize-y px-3.5 py-3 leading-[1.5]");
export const pageLabelClass = "text-[0.9375rem] font-medium leading-[1.47] text-ink";

/** What a refused control carries; nothing while its field has no `error`. */
export const fieldError = (id: string, error: unknown) => (error ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

/** The focus to a refused field, and the whole field, its sentence included, into view: on a touch screen at its top, clear of the keyboard that comes up. */
export function focusField(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.focus({ preventScroll: true });
  const block = window.matchMedia("(pointer: coarse)").matches ? "start" : "nearest";
  // (after the frame that draws the sentence)
  requestAnimationFrame(() => (el.closest("[data-field]") ?? el).scrollIntoView({ block }));
}

export default function PageField({
  label,
  htmlFor,
  hint,
  error,
  errorTestId,
  errorCode,
  children,
}: {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  /** What is wrong with the field: one plain sentence, in the hint's place. */
  error?: ReactNode;
  errorTestId?: string;
  errorCode?: string;
  children: ReactNode;
}) {
  return (
    <div className="scroll-mb-6 scroll-mt-[calc(var(--site-header-h)+1rem)] space-y-2.5" data-field="">
      <label htmlFor={htmlFor} className={cx(pageLabelClass, "block")}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-[0.9375rem] leading-[1.47] text-danger" data-testid={errorTestId} data-code={errorCode}>
          {error}
        </p>
      ) : (
        hint && <p className="type-small text-ink-3">{hint}</p>
      )}
    </div>
  );
}
