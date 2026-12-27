"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { buttonClass } from "@/components/ui/Button";
import EscapedPlate from "@/components/site/EscapedPlate";
import { claimChunkReload, isChunkLoadFailure, isStudioPath } from "@/lib/chunkLoad";
import { BASE_PATH } from "@/lib/site";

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
 *   --- page-failed --- (round three, fix) And Go to the home page, a plain link (a full page load, not the client router,
 *   whose scripts may be what failed) to this language's home page. Its line blames the connection only for a script that
 *   did not arrive: any other error says the page stopped working.
 * It sits inside the locale layout, under its message provider, and reads only Pwa, which that provider carries on every page
 * (tests/clientMessages.test.ts). It draws no navbar: the navbar's own scripts may be what failed.
 * --- plate-redesign --- No card: the title in the page-title step, then the line with Try again, the one solid button, and
 * Go to the home page as a text link, beside the square plate of a ball outside its last ring (EscapedPlate.tsx, under them
 * on a phone). The line and its two ways out are still the alert the smoke suite reads (`page-failed`).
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
  const locale = useLocale();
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
    <main id="content" className="flex min-h-svh items-center bg-bg text-ink">
      <div className="site-container grid w-full items-center gap-x-6 gap-y-10 py-12 sm:py-16 md:grid-cols-12 lg:py-20">
        <div className="md:col-span-7">
          <h1 className="type-d2 text-ink">{t("pageErrorTitle")}</h1>
          <div role="alert" data-testid="page-failed">
            <p className="type-lede mt-5 max-w-[30em] text-ink-2">{isChunkLoadFailure(error) ? t("pageFailed") : t("pageCrashed")}</p>
            <div className="mt-8 flex flex-col gap-x-8 gap-y-4 sm:flex-row sm:flex-wrap sm:items-center">
              <button type="button" onClick={() => window.location.reload()} className={buttonClass({ variant: "primary", size: "xl" })}>
                {t("offlineRetry")}
              </button>
              <a href={`${BASE_PATH}/${locale}/`} data-testid="page-failed-home" className="text-link inline-flex items-center text-base font-medium [@media(pointer:coarse)]:min-h-11">
                {t("pageFailedHome")}
              </a>
            </div>
          </div>
        </div>
        <EscapedPlate className="max-w-[400px] md:col-span-5 md:justify-self-end" />
      </div>
    </main>
  );
}
