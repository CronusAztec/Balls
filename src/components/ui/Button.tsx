import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx";

/*
 * --- site-redesign --- Buttons. `buttonClass()` styles links (next-intl <Link>, <a>) the same way.
 * --- plate-redesign --- One solid button a view, the next thing to do: `primary`, the ink on paper and the bone on the
 * plate (the ground's own colour stands on it). Every other button is outlined (`secondary`: a 1 px control border), quiet
 * (`ghost`: no border) or a text link. `danger` is the destructive one: danger text and border, never a solid red. Four
 * heights: xl 52 px for a page's main action, lg 44 px on pages, md 40 px (the transport; 44 px on touch), sm 32 px in
 * dense panels (44 px on touch). Hover is the ink border on surface-1, pressed is surface-2, disabled is the third ink on
 * a hairline. No pill, no glow: radius 4, and the focus ring is the page's (globals.css).
 */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap select-none cursor-pointer transition-colors duration-150 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed";
const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm [@media(pointer:coarse)]:min-h-11",
  md: "h-10 px-4 text-md [@media(pointer:coarse)]:min-h-11",
  lg: "h-11 px-5 text-[0.9375rem]",
  xl: "h-13 px-7 text-base",
};
// --- pay-buttons --- A button whose words can need two lines (a long label in a narrow column, the pricing page's "Cripto:
// BTC, ETH, USDT y más de 300 monedas" at 320 px): the words wrap, centred, and the button grows from its size's height, so
// they never run past its edges or push the page sideways. A class added after BASE cannot do it: whitespace-nowrap and h-10
// win over whitespace-normal and h-auto in the stylesheet's order.
const BASE_WRAP = BASE.replace("whitespace-nowrap", "whitespace-normal text-center");
const WRAP_SIZES: Record<ButtonSize, string> = {
  sm: "min-h-8 px-3 py-1 text-sm leading-snug [@media(pointer:coarse)]:min-h-11",
  md: "min-h-10 px-4 py-2 text-md leading-snug [@media(pointer:coarse)]:min-h-11",
  lg: "min-h-11 px-5 py-2 text-[0.9375rem] leading-snug",
  xl: "min-h-13 px-7 py-3 text-base leading-snug",
};
// (a disabled button of any variant: the third ink, on a hairline where the variant has a border, on no fill)
const OFF = "disabled:text-ink-3 aria-disabled:text-ink-3";
// (the solid button keeps the class names `bg-accent text-accent-ink`: the accent token is the ink and what stands on it is
// the ground's colour (globals.css), and the smoke suite tells a solid button from the others by `bg-accent`)
const VARIANTS: Record<ButtonVariant, string> = {
  primary: `border border-accent bg-accent text-accent-ink hover:border-accent-strong hover:bg-accent-strong active:border-accent-strong active:bg-accent-strong disabled:border-line disabled:bg-transparent aria-disabled:border-line aria-disabled:bg-transparent ${OFF}`,
  secondary: `border border-line-strong text-ink hover:border-ink hover:bg-surface-1 active:bg-surface-2 disabled:border-line disabled:bg-transparent aria-disabled:border-line aria-disabled:bg-transparent ${OFF}`,
  ghost: `text-ink-2 hover:bg-surface-1 hover:text-ink active:bg-surface-2 disabled:bg-transparent aria-disabled:bg-transparent ${OFF}`,
  danger: `border border-danger text-danger hover:bg-surface-1 active:bg-surface-2 disabled:border-line disabled:bg-transparent aria-disabled:border-line aria-disabled:bg-transparent ${OFF}`,
};

export function buttonClass({ variant = "secondary", size = "md", block = false, wrap = false, className }: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; wrap?: boolean; className?: string } = {}): string {
  return cx(wrap ? BASE_WRAP : BASE, wrap ? WRAP_SIZES[size] : SIZES[size], VARIANTS[variant], block && "w-full", className);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** A leading icon (decorative). */
  icon?: ReactNode;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "secondary", size = "md", block, icon, className, children, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={buttonClass({ variant, size, block, className })} {...rest}>
      {icon}
      {children}
    </button>
  );
});

export default Button;
