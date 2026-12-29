"use client";

import { useTranslations } from "next-intl";
import { useEntitlement } from "@/lib/billing/entitlement";
import { cx } from "@/components/ui/cx";

/** --- free-watermark --- A water drop on the kit's 20 px grid (1.5 px strokes in currentColor, decorative). */
export function IconWatermark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={cx("shrink-0", className)}>
      <path d="M10 3c2.9 3.5 4.75 6.1 4.75 8.5a4.75 4.75 0 0 1-9.5 0C5.25 9.1 7.1 6.5 10 3Z" />
      <path d="M8 12.5a2 2 0 0 0 2 2" />
    </svg>
  );
}

/**
 * --- free-watermark --- The tag on a video-making button (Record Video, the fast export, Render batch, the bot's Render all,
 * the desktop queue) for a visitor without a Pro licence: the video it makes carries the watermark. A drop and "Watermark"
 * (the drop alone with `compact`, in the transport bar), the explanation as its tooltip and in the button's accessible name.
 * Nothing while the licence is being checked or for a Pro licence, so a Pro user's buttons look – and are named – as before.
 *
 * Display only: whether a video is watermarked is sealed by lib/watermark/seal.ts when it starts, from the verified licence –
 * removing this tag (or anything else on the page) changes nothing in the video.
 *
 * `tone`: "accent" on the quiet buttons, "inherit" on a filled one (the button's own ink).
 * --- plate-redesign --- No box, no capitals: a drop and the word in the small type. (The border is there unseen: the
 * skeleton of the studio's bar keeps the tag's room by its box, StudioSkeleton.tsx.)
 *
 * --- plate-redesign --- `quiet`: the tag without its picture, for the studio's bar and notes from 1024 px, where one line
 * under the bar says it in words, and for the panels' own video buttons, which have FreeClipsLine under them. The explanation stays in the button's accessible name and on the tag, as before.
 */
/** --- plate-redesign --- What a panel says under its video-making button, in words: free clips carry a small watermark. Nothing for Pro. */
export function FreeClipsLine() {
  const t = useTranslations("Watermark");
  const { status } = useEntitlement();
  return status === "free" ? <p className="text-xs leading-snug text-ink-3">{t("footNote")}</p> : null;
}

export default function WatermarkBadge({ className, tone = "accent", compact = false, quiet = false }: { className?: string; tone?: "accent" | "inherit"; compact?: boolean; quiet?: boolean }) {
  const t = useTranslations("Watermark");
  const { status } = useEntitlement();
  if (status !== "free") return null;
  const tip = t("liveTagTip"); // --- watermark-everywhere --- (free simulations carry the mark too, not only the videos)
  if (quiet)
    return (
      <span data-watermark-tag="" title={tip} className="sr-only">
        {` – ${tip}`}
      </span>
    );
  return (
    <span
      data-watermark-tag=""
      title={tip}
      className={cx(
        "inline-flex shrink-0 items-center gap-1 border border-transparent px-1 text-xs font-normal leading-4",
        tone === "accent" ? "text-ink-3" : "text-current",
        className,
      )}
    >
      <IconWatermark size={11} />
      {!compact && <span aria-hidden="true">{t("tag")}</span>}
      <span className="sr-only">{` – ${tip}`}</span>
    </span>
  );
}
