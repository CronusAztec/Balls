"use client";

import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { isDesktopApp } from "@/lib/desktop/bridge";

/* --- desktop-exe --- "Download for Windows" on the landing page (links the download page; hidden inside the app itself).
   --- site-redesign --- The hero (a server component) passes the labels, so the landing page's client messages leave the
   Desktop namespace out (i18n/clientMessages.ts).
   --- plate-redesign --- A text link beside the hero's one solid button (44 px high, a finger's target). */
export default function DownloadAppButton({ label, note }: { label: string; note: string }) {
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isDesktopApp()), []);
  if (inApp) return null;
  return (
    <Link href="/download" className="text-link inline-flex min-h-11 items-center text-[0.9375rem] font-medium" title={note} data-testid="hero-download" data-track="cta_click" data-track-id="hero_download">
      {label}
    </Link>
  );
}
