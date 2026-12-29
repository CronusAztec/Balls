"use client";

import { useTranslations } from "next-intl";
import { useEntitlement } from "@/lib/billing/entitlement";
import { cx } from "@/components/ui/cx";

/**
 * --- free-watermark --- Since the watermark gate only Publish's buttons carry it (Pro only); the video-making ones carry the
 * watermark tag (WatermarkBadge.tsx) and work for everyone.
 *
 * --- paywall-gate --- The lock on a video-creating button for a free visitor: a "Pro" tag, "Pro feature" as its
 * tooltip and in the button's accessible name. Nothing while the licence is being checked or for a Pro licence, so a Pro
 * user's buttons look – and are named – exactly as before. The button itself stays enabled: pressing it opens the Unlock
 * dialog (the guard, lib/billing/guard.ts).
 *
 * `tone`: "accent" on the quiet buttons, "inherit" on a filled one (the button's own ink).
 * --- plate-redesign --- No box, no capitals, no padlock: the word "Pro" in the small type, and the line under the buttons says it
 * in a sentence.
 */
export default function LockBadge({ className, tone = "accent" }: { className?: string; tone?: "accent" | "inherit" }) {
  const t = useTranslations("Billing");
  const { status } = useEntitlement();
  if (status !== "free") return null;
  return (
    <span
      data-pro-lock=""
      title={t("proFeature")}
      className={cx(
        "inline-flex shrink-0 items-center px-1 text-xs font-normal leading-4",
        tone === "accent" ? "text-ink-3" : "text-current",
        className,
      )}
    >
      <span aria-hidden="true">{t("proTag")}</span>
      <span className="sr-only">{` – ${t("proFeature")}`}</span>
    </span>
  );
}
