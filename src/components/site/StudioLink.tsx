"use client";

import type { ComponentProps } from "react";
import { Link, useWarmUp } from "@/i18n/navigation";
import { playOnArrivalClick } from "@/lib/playOnArrival"; // --- play-on-arrival ---
import { pendingClick } from "@/lib/linkPending"; // --- link-pending ---

/*
 * --- link-no-prefetch --- A link to the studio that loads the studio when a visitor shows intent (pointer over, finger down,
 * keyboard focus) instead of in the background of every page (src/i18n/navigation.ts). The landing page's main call to action is
 * a server component, so this small client component carries the handlers.
 * --- play-on-arrival --- (round two C2) A click on it plays the studio's run as the studio opens (lib/playOnArrival.ts).
 * --- link-pending --- (round four S1.3) and dims the link until the studio arrives (lib/linkPending.ts).
 */
export default function StudioLink({ onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href?: "/simulator" }) {
  const warm = useWarmUp("/simulator");
  return (
    <Link
      {...props}
      {...warm}
      href="/simulator"
      onClick={(e) => {
        onClick?.(e);
        playOnArrivalClick(e, "/simulator");
        pendingClick(e); // --- link-pending ---
      }}
    />
  );
}
