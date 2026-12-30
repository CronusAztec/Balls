import { startQuery } from "@/lib/studioLooks";

/*
 * --- sourced-guide --- A link of the site's own guide (/tiktok-ball-videos) into one tool of the studio: `?open=<setting>`
 * opens that setting's group in the panel and gives it the focus once the engine is ready, as the stage strip's readouts do
 * (OPEN_SETTING_EVENT, answered by Controls.tsx). It is a word for the visit, like `?make=1`, and no setting: a shared link
 * never carries it (the page's own mirror of the address drops it) and an old link plays as before. Only the settings listed
 * here can be named; any other word is ignored. The run waits for Start, because the visitor came to set something.
 */

/** The address word. */
export const OPEN_PARAM = "open";

/** The settings a link may open, by their search keys (SECTION_KEYS in Controls.tsx). */
export const OPEN_SETTINGS = ["clipHookTitle", "clipCheck", "videoDuration", "publish", "fastExportFps"] as const;
export type OpenSetting = (typeof OPEN_SETTINGS)[number];

/** The setting a studio address asks to open, or null. */
export function wantedSetting(search: string): OpenSetting | null {
  const word = new URLSearchParams(search).get(OPEN_PARAM);
  return OPEN_SETTINGS.find((key) => key === word) ?? null;
}

/** The studio on Classic's start look with one setting open. */
export function studioToolHref(setting: OpenSetting): string {
  return `/simulator?${startQuery("classic")}&${OPEN_PARAM}=${setting}`;
}
// --- end sourced-guide ---
