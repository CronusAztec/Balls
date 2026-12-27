"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { getDesktop } from "@/lib/desktop/bridge";
import { appReleaseId } from "@/content/changelogId";

/*
 * --- changelog --- Inside the Windows app only (window.desktop exists nowhere else): which version this is, with a link to its
 * release on the page. The static HTML renders nothing (the same on the server and on the first client render), the note
 * appears after mount, so hydration never differs. Reads ChangelogLive (i18n/clientMessages.ts: PAGE_CLIENT_NAMESPACES["/changelog"]).
 * The page hands it the versions that have a release ("appVersions") instead of the changelog's data, so the client chunk stays small.
 * --- plate-redesign --- A sentence over the filter, with its link: no box, no colour.
 */
export default function ChangelogYourVersion({ appVersions }: { appVersions: readonly string[] }) {
  const t = useTranslations("ChangelogLive");
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getDesktop()
      ?.info()
      .then((info) => live && setVersion(info.version))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  if (!version) return null;
  const known = appVersions.includes(version);
  return (
    <p role="status" className="mb-6 max-w-[42rem] text-base leading-[1.5] text-ink" data-testid="changelog-your-version">
      {t("youRun", { version })}{" "}
      {known && (
        <a href={`#${appReleaseId(version)}`} className="text-link font-medium">
          {t("jump")}
        </a>
      )}
    </p>
  );
}
