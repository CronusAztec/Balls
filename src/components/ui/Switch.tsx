import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/*
 * --- site-redesign --- An on/off switch: a button with aria-pressed (the panel's toggles are pressed / not pressed
 * buttons, and tools and the smoke test know them that way), drawn as a track and a thumb. `children` is its text
 * (ON / OFF) – kept for screen readers and innerText, hidden from sight.
 * --- plate-redesign --- 36 × 20: an outlined track that fills with the ink when on, and a 12 px round thumb (the third
 * ink when off, the ground's colour when on). Disabled, as the button and the field: a hairline track with no fill and
 * the thumb in the third ink, where it stood (it was the whole switch at 40 %).
 */
export default function Switch({ pressed, children, className, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & { pressed: boolean; children?: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cx(
        "group/sw relative inline-flex h-5 w-9 shrink-0 items-center rounded-[10px] border cursor-pointer transition-colors duration-150 disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent",
        "[@media(pointer:coarse)]:before:absolute [@media(pointer:coarse)]:before:-inset-3 [@media(pointer:coarse)]:before:content-['']",
        pressed ? "border-ink bg-ink" : "border-line-strong enabled:hover:border-ink",
        className,
      )}
      {...rest}
    >
      <span aria-hidden="true" className={cx("absolute top-[3px] left-[3px] h-3 w-3 rounded-full transition-transform duration-150", pressed ? "translate-x-4 bg-bg group-disabled/sw:bg-ink-3" : "bg-ink-3")} />
      {children !== undefined && <span className="sr-only">{children}</span>}
    </button>
  );
}
