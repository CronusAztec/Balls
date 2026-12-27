import type { LabelHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/*
 * --- site-redesign --- Form fields: Label (13 px, ink-2), Hint (12 px, ink-3), and the shared input / select / textarea
 * styling. Field lays a label, a control and a hint out on the 4 px grid.
 * --- plate-redesign --- A field is an outline on its ground: a 1 px control border, radius 4, no fill. The border turns
 * ink under the pointer and while it has the focus (with the page's 2 px ring); an error is the caller's danger border
 * with one plain sentence beside it (Hint, tone "danger"). 36 px high, 44 px on touch.
 */

export const inputClass =
  "w-full h-9 rounded-md border border-line-strong bg-transparent px-3 text-md text-ink placeholder:text-ink-3 transition-colors duration-150 hover:border-ink focus:border-ink disabled:cursor-not-allowed disabled:border-line disabled:text-ink-3 [@media(pointer:coarse)]:min-h-11";
export const textareaClass =
  "w-full rounded-md border border-line-strong bg-transparent px-3 py-2 text-md leading-relaxed text-ink placeholder:text-ink-3 transition-colors duration-150 hover:border-ink focus:border-ink resize-y";
// --- select-chevron --- (Lane E, E5) the arrow's SVG with no space and no quote in it (%20, %27): a space split the class in two and
// the escaped quotes hid it from Tailwind, so no select drew its arrow
// --- plate-redesign --- the arrow is drawn in one grey that both grounds show (#74747a, the paper's control border: 4.1 to 1
// on paper, 4.2 to 1 on the plate): a background picture cannot read the ink
export const selectClass =
  "w-full h-9 rounded-md border border-line-strong bg-transparent pl-3 pr-8 text-md text-ink cursor-pointer appearance-none bg-[length:16px_16px] bg-[position:right_8px_center] bg-no-repeat transition-colors duration-150 hover:border-ink focus:border-ink disabled:cursor-not-allowed disabled:border-line disabled:text-ink-3 [@media(pointer:coarse)]:min-h-11 bg-[image:url(data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2020%2020%27%20fill=%27none%27%20stroke=%27%2374747a%27%20stroke-width=%271.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27m5.5%208%204.5%204.5L14.5%208%27/%3E%3C/svg%3E)]";

export function Label({ className, children, ...rest }: LabelHTMLAttributes<HTMLLabelElement> & { children: ReactNode }) {
  return (
    <label className={cx("text-sm font-medium text-ink-2", className)} {...rest}>
      {children}
    </label>
  );
}

export function Hint({ id, children, className, tone = "default" }: { id?: string; children: ReactNode; className?: string; tone?: "default" | "warn" | "danger" | "ok" }) {
  const color = tone === "warn" ? "text-warn" : tone === "danger" ? "text-danger" : tone === "ok" ? "text-ok" : "text-ink-3";
  return (
    <p id={id} className={cx("text-xs leading-relaxed", color, className)}>
      {children}
    </p>
  );
}

export default function Field({ label, htmlFor, hint, aside, children, className }: { label: ReactNode; htmlFor?: string; hint?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx("space-y-2", className)}>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={htmlFor}>{label}</Label>
        {aside}
      </div>
      {children}
      {hint && <Hint>{hint}</Hint>}
    </div>
  );
}
