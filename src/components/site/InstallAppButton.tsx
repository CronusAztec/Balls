"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { SITE_NAME } from "@/lib/site";
import { installPromptAvailable, promptInstall, subscribeInstallPrompt } from "./installPrompt";
import { IconDownload } from "@/components/ui/icons";

/**
 * "Install app" button (feature pwa): shown only while the browser offers to install the site
 * (Chrome, Edge, Android), hidden once installed or when the app already runs in its own window.
 * --- first-screen --- (round five S4.2) On a touch screen the button is a full-size target, 44 px high (32 px under a mouse).
 */
export default function InstallAppButton() {
  const t = useTranslations("Pwa");
  const available = useSyncExternalStore(subscribeInstallPrompt, installPromptAvailable, () => false);
  if (!available) return null;
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => void promptInstall()}
        title={t("installAppTip", { siteName: SITE_NAME })}
        data-testid="pwa-install"
        data-track="cta_click"
        data-track-id="footer_install"
        className="inline-flex h-8 [@media(pointer:coarse)]:h-11 items-center gap-1.5 rounded-md border border-line-strong px-3 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink hover:bg-surface-1 active:bg-surface-2 cursor-pointer"
      >
        <IconDownload size={16} />
        {t("installApp")}
      </button>
    </div>
  );
}
