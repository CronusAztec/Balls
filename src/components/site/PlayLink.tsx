"use client";

import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { playOnArrivalClick } from "@/lib/playOnArrival";
import { pendingClick } from "@/lib/linkPending"; // --- link-pending ---

/*
 * --- play-on-arrival --- (round two C2) A link into the studio whose run plays as the studio opens (lib/playOnArrival.ts): the
 * site's Link with the click's word for the studio. The pages that hold these links are server components, so this small
 * client component carries the handler: a mode page's Open in the studio, the gallery's and the landing row's Try it, the
 * hero's pictures.
 * --- link-pending --- (round four S1.3) and the link dims at the tap until the studio arrives (lib/linkPending.ts).
 */
export default function PlayLink({ href, onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return (
    <Link
      {...props}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        playOnArrivalClick(e, href);
        pendingClick(e); // --- link-pending ---
      }}
    />
  );
}
