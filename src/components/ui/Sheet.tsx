"use client";

import Dialog, { type DialogProps } from "./Dialog";

/*
 * --- site-redesign --- A modal sheet: the Dialog anchored to an edge (a panel that slides in from the right, a bottom
 * sheet on phones). Same focus trap, Esc, scrim and focus return as the Dialog.
 * --- plate-redesign --- The bottom sheet is as wide as the screen, with a 44 px head; a centred dialog is that same sheet
 * on a phone (Dialog.tsx).
 */
export default function Sheet({ side = "right", ...props }: Omit<DialogProps, "placement"> & { side?: "right" | "bottom" }) {
  return <Dialog placement={side} {...props} />;
}
