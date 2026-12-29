"use client";

import { useState } from "react";
import { buttonClass, type ButtonVariant } from "@/components/ui/Button";

/*
 * --- plate-redesign --- A small button that copies a text and says so for a moment: a receipt reference (the pricing page)
 * and the press page's descriptions. It gets its words as props, so a static page needs no client messages for it.
 */
export default function CopyButton({ text, label, copied, describedBy, testId, variant = "ghost", className }: { text: string; label: string; copied: string; describedBy?: string; testId?: string; variant?: ButtonVariant; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      /* clipboard unavailable: the text is on screen to select */
    }
  };
  return (
    <button type="button" className={buttonClass({ variant, size: "sm", className })} onClick={() => void copy()} aria-describedby={describedBy} data-testid={testId}>
      <span aria-live="polite">{done ? copied : label}</span>
    </button>
  );
}
