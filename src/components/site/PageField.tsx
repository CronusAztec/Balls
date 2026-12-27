import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";

/*
 * --- plate-redesign --- A form field on a page (the feedback form, the account page): the label in the ink at 15 px, a
 * 44 px outline with 16 px text (so a phone does not zoom into it), and one plain sentence under it. The studio's panels keep
 * the denser field of components/ui/Field.tsx. The classes are written whole here, not added to that field's: two heights on
 * one element would leave the choice to the stylesheet's order.
 */

const control = "w-full rounded-md border border-line-strong bg-transparent text-base text-ink placeholder:text-ink-3 transition-colors duration-150 hover:border-ink focus:border-ink";
export const pageInputClass = cx(control, "h-11 px-3.5 disabled:cursor-not-allowed disabled:border-line disabled:text-ink-3");
export const pageTextareaClass = cx(control, "resize-y px-3.5 py-3 leading-[1.5]");
export const pageLabelClass = "text-[0.9375rem] font-medium leading-[1.47] text-ink";

export default function PageField({ label, htmlFor, hint, children }: { label: ReactNode; htmlFor: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2.5">
      <label htmlFor={htmlFor} className={cx(pageLabelClass, "block")}>
        {label}
      </label>
      {children}
      {hint && <p className="type-small text-ink-3">{hint}</p>}
    </div>
  );
}
