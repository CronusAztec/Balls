"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { buttonClass } from "@/components/ui/Button";
import { claimChunkReload, isChunkLoadFailure, isStudioPath } from "@/lib/chunkLoad";

/*
 * --- page-failed --- (round three S3.2) The locale segment's error page: what a visitor sees when a page under /<locale>/
 * fails to draw in the browser. The likeliest cause is one of the page's scripts that did not arrive on a flaky connection,
 * for example a mode card tapped on the home page whose studio chunk failed: without this page Next drew its black English
 * "Application error" with no button. (A deploy is not the cause: Next compares the build id and loads the new page.)
 * - The error goes to the window first (reportError), as Next's own error page sent it, so a crash still reaches the
 *   browser's error event and the smoke suite's pageerror listeners.
 * - A chunk that did not load reloads the page once (lib/chunkLoad.ts claimChunkReload): never on a page that is itself a
 *   reload, and only while the studio skeleton's one-shot sessionStorage flag is unset, so this page and the skeleton
 *   (StudioSkeleton.tsx) share one reload. The flag is set first, in try/catch: where the browser blocks site data, nothing
 *   reloads by itself.
 *   --- review fix (page-failed) --- Only on the studio's page: elsewhere nothing would take the flag away again (the
 *   skeleton does, once the studio has taken over), so there the navigation type alone keeps it to one reload.
 * - Everything else, and a second failure, draws a small card in the visitor's language with Try again, which reloads.
 * It sits inside the locale layout, under its message provider, and reads only Pwa, which that provider carries on every page
 * (tests/clientMessages.test.ts). It draws no navbar: the navbar's own scripts may be what failed.
 */

/** The type of this page view's navigation ("reload" once the page has reloaded itself or the visitor reloaded it). */
function navigationType(): string | undefined {
  try {
    return (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
  } catch {
    return undefined;
  }
}

export default function PageError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("Pwa");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (typeof window.reportError === "function") window.reportError(error);
    else console.error(error);
    if (isChunkLoadFailure(error) && claimChunkReload(navigationType(), () => window.sessionStorage, isStudioPath(window.location.pathname))) window.location.reload();
    else setFailed(true);
  }, [error]);
  // (nothing while the page reloads itself)
  if (!failed) return null;
  return (
    <main id="content" className="flex min-h-svh items-center justify-center bg-bg px-4 py-16 text-ink">
      <div role="alert" data-testid="page-failed" className="flex w-full max-w-sm flex-col items-center gap-5 rounded-lg border border-line bg-surface-1 px-6 py-8 text-center">
        <p className="text-md leading-relaxed font-medium text-ink">{t("pageFailed")}</p>
        <button type="button" onClick={() => window.location.reload()} className={buttonClass({ variant: "primary", size: "md" })}>
          {t("offlineRetry")}
        </button>
      </div>
    </main>
  );
}
