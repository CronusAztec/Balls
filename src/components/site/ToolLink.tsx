"use client";

import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { pendingClick } from "@/lib/linkPending";

/*
 * --- sourced-guide --- A link from the guide to one tool of the studio (lib/studioOpen.ts `studioToolHref`) or to the modes. It
 * dims at the tap until the next page arrives, as the site's other links into the studio do, but leaves no word to play the
 * run (lib/playOnArrival.ts): the visitor comes to set something, so the run waits for Start.
 */
export default function ToolLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href" | "onClick"> & { href: string }) {
  return <Link {...props} href={href} onClick={pendingClick} />;
}
