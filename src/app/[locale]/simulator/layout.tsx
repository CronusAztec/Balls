import type { Viewport } from "next";
import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import StudioLoadGuard from "@/components/simulator/studio/StudioLoadGuard";
import StudioSkeleton from "@/components/simulator/studio/StudioSkeleton";
import { SkeletonModeFill, StudioLoadingHeader } from "@/components/simulator/studio/StudioLoading";
import { BASE_PATH } from "@/lib/site";
import { MODE_IDS } from "@/lib/physics/types";
import { PWA_BACKGROUND_COLOR } from "@/lib/pwa";

// --- plate-redesign --- the studio is a plate: the browser's own bar is the plate's colour here (the installed app's splash
// colour, the same near-black), where every other page says the paper's
// --- plate-redesign --- (the studio's page reaches the screen's edges on a phone with a notch or a home bar, and keeps clear
// of them itself: globals.css, env(safe-area-inset-*) on the page's sides, the rail's foot and the sideways layout's height)
export const viewport: Viewport = { themeColor: PWA_BACKGROUND_COLOR, viewportFit: "cover" };

/*
 * --- review fix (studio-first-open) --- The studio's layout: a Suspense boundary around the simulator page, whose fallback
 * is the page's first screen while the studio's scripts load (the studio's header and its skeleton, StudioSkeleton.tsx).
 * A client-side navigation into the studio (a mode card, the hero's pictures, Open the studio) shows it straight away: the
 * page's client components wait for the studio's scripts, and with no boundary above them the router kept the page the
 * visitor had left on screen, unchanged, for about 8 s on a phone. The fallback's client parts come from a module only this
 * layout imports (StudioLoading.tsx says why). A visit by address renders the page as before: its own skeleton is in its
 * HTML, and this fallback is not.
 */

export default async function SimulatorLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale });
  const names = Object.fromEntries(MODE_IDS.map((id) => [id, t(`Modes.${id}.name`)]));
  const labels = { mode: t("SiteRedesign.studio.mode"), start: t("Simulator.startSimulator"), record: t("Controls.recordVideo") /* --- transport-words --- (round two Z1d) */, failed: t("SimulatorPage.notLoaded"), reload: t("SimulatorPage.reload"), noScript: t("SimulatorPage.noScript") };
  const card = (
    <div data-ground="plate" className="min-h-screen bg-bg text-ink" /* --- plate-redesign --- the plate, as the page it stands in for */>
      <StudioLoadingHeader />
      <div id="content">
        <StudioSkeleton names={names} base={BASE_PATH} labels={labels} fill={<SkeletonModeFill names={names} base={BASE_PATH} />} />
      </div>
    </div>
  );
  return (
    // --- plate-redesign --- (the loader's own 120 s timeout no longer swaps the studio's failed card for the error page's)
    <StudioLoadGuard card={card}>
      <Suspense fallback={card}>{children}</Suspense>
    </StudioLoadGuard>
  );
}
