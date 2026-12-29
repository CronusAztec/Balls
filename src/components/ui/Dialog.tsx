"use client";

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { cx } from "./cx";
import { IconClose } from "./icons";

/*
 * --- site-redesign --- A modal dialog on the native <dialog> element (showModal): the rest of the page is inert while it
 * is open and does not scroll, so the focus stays inside; Esc and a click on the scrim close it; the focus goes back to whatever opened it.
 * Render it only while it is open ({open && <Dialog …/>}) – nothing of it stays in the page when closed.
 *
 * `placement`: "center" (the picker), "top" (the palette) or the "bottom" / "right" sheets.
 * --- plate-redesign --- A sheet of surface-1 with a 1 px control border, radius 4, no shadow: a title, a close button and,
 * by the design's rule, at most one solid button inside. The scrim is the ground at 60 % (globals.css). On a phone (under
 * 640 px) a centred dialog is a bottom sheet: as wide as the screen, on its foot, with a 44 px head.
 */
export interface DialogProps {
  onClose: () => void;
  /** The dialog's name (shown as its heading unless `hideTitle`). */
  title: string;
  hideTitle?: boolean;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  placement?: "center" | "top" | "bottom" | "right";
  /** The element to focus first (else the first focusable element inside). */
  initialFocus?: RefObject<HTMLElement | null>;
  /** The close button's name (translated; the button is left out with `hideTitle` – Esc and the scrim close it). */
  closeLabel: string;
  /**
   * --- plate-redesign --- The box ends above the on-screen keyboard (a dialog with a field that lists what it finds): on a touch
   * screen the visual viewport's loss is on the box as --dialog-kb, and globals.css takes it off its height.
   */
  aboveKeyboard?: boolean;
  /** Extra content on the header's right, before the close button. */
  headerAside?: ReactNode;
  id?: string;
}

const PLACEMENT: Record<NonNullable<DialogProps["placement"]>, string> = {
  center:
    "m-auto w-[min(960px,var(--dialog-room))] max-h-[min(760px,calc(100dvh-32px))] rounded-md border max-sm:mx-0 max-sm:mt-auto max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0",
  top: "mx-auto mt-[12vh] mb-auto w-[min(640px,var(--dialog-room))] max-h-[min(560px,calc(100dvh-24vh))] rounded-md border",
  bottom: "mt-auto mb-0 mx-0 w-full max-w-none max-h-[85dvh] rounded-t-md border-t",
  right: "ml-auto mr-0 my-0 h-dvh max-h-none w-[min(360px,100vw)] rounded-none border-l",
};

/** --- plate-redesign --- The page behind an open dialog does not scroll (a wheel over the scrim, or past a short dialog's
 * end, moved it). Where the page has a scroll bar of its own, its strip stays, so nothing behind shifts. Counted: a dialog
 * opened from another lets the page go only with the last one. */
let held = 0;
function holdPage(): () => void {
  const root = document.documentElement;
  if (held++ === 0) {
    if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
  }
  return () => {
    if (--held > 0) return;
    root.style.overflow = "";
    root.style.scrollbarGutter = "";
  };
}

export default function Dialog({ onClose, title, hideTitle = false, children, className, bodyClassName, placement = "center", initialFocus, closeLabel, aboveKeyboard = false, headerAside, id }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    const letGo = holdPage();
    const first = initialFocus?.current ?? dialog.querySelector<HTMLElement>("[data-autofocus], input, select, textarea, button:not([data-dialog-close]), [href], [tabindex]:not([tabindex='-1']):not([data-tip])"); // --- studio-fit --- (an info tip is no first control)
    first?.focus();
    const onCancel = (e: Event) => {
      e.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener("cancel", onCancel);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      if (dialog.open) dialog.close();
      letGo();
      // Back to the control that opened the dialog (when it is still in the page and nothing else took the focus).
      if (opener && opener.isConnected && (document.activeElement === document.body || document.activeElement === null)) opener.focus();
    };
    // Opened once per mount; the focus target is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    const view = window.visualViewport;
    if (!aboveKeyboard || !dialog || !view) return;
    const read = () => {
      // (a pinch zoom makes the visual viewport smaller too: at its scale it is whole; and a browser bar is no keyboard)
      const covered = Math.round(window.innerHeight - view.height * view.scale);
      if (covered >= 120) dialog.style.setProperty("--dialog-kb", `${covered}px`);
      else dialog.style.removeProperty("--dialog-kb");
    };
    read();
    view.addEventListener("resize", read);
    return () => view.removeEventListener("resize", read);
  }, [aboveKeyboard]);

  return (
    <dialog
      ref={ref}
      id={id}
      aria-modal="true"
      aria-labelledby={titleId}
      data-placement={placement}
      data-above-keyboard={aboveKeyboard || undefined}
      className={cx("ui-dialog fixed inset-0 overflow-hidden border-line-strong bg-surface-1 p-0 text-ink backdrop:bg-transparent", PLACEMENT[placement], className)}
      onMouseDown={(e) => {
        // A press on the scrim (the dialog element itself, outside its content) closes it.
        if (e.target === e.currentTarget) onCloseRef.current();
      }}
    >
      <div className={cx("flex max-h-[inherit] h-full flex-col", (placement === "center" || placement === "bottom") && "max-sm:pb-[env(safe-area-inset-bottom)]", placement === "bottom" && "px-[max(env(safe-area-inset-left),env(safe-area-inset-right))]", placement === "right" && "pr-[env(safe-area-inset-right)]" /* --- plate-redesign --- (clear of a notch at the side: the sheet's ground still reaches the edge) */)}>
        {hideTitle ? (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : (
          <div className={cx("flex h-14 shrink-0 items-center gap-3 border-b border-line px-4 sm:pl-6", (placement === "center" || placement === "bottom") && "max-sm:h-11 max-sm:pr-0")}>
            <h2 id={titleId} className="min-w-0 flex-1 truncate font-sans text-base font-semibold tracking-normal text-ink">
              {title}
            </h2>
            {headerAside}
            <button
              type="button"
              data-dialog-close=""
              onClick={() => onCloseRef.current()}
              aria-label={closeLabel}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink active:bg-surface-3 cursor-pointer [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            >
              <IconClose />
            </button>
          </div>
        )}
        <div className={cx("min-h-0 flex-1 overflow-y-auto", bodyClassName)}>{children}</div>
      </div>
    </dialog>
  );
}
