/*
 * --- page-failed --- (round three S3.2) A script or stylesheet of the site that did not arrive (a flaky phone connection):
 * webpack's ChunkLoadError ("Loading chunk 4893 failed. (error: <its address>)") and the CSS loader's "Loading CSS chunk 12
 * failed.". The locale error page (src/app/[locale]/error.tsx) reloads once for one, and the fast export's status line
 * (FastExportSection.tsx) says in the visitor's language that its code did not load instead of printing the raw English text
 * with the chunk's address. Pure: no React, no browser globals (the page hands in what it reads).
 */

/** The message of a chunk that did not load (webpack's and the CSS loader's wording; the chunk is a number, or a name such as app/[locale]/page). */
export const CHUNK_LOAD_FAILED = /Loading (?:CSS )?chunk \S+ failed/;

/** The one-shot flag of the automatic reload, in sessionStorage: the studio skeleton's own (StudioSkeleton.tsx STUDIO_RELOAD_KEY, pinned by tests/pageFailed.test.ts), so the skeleton and the error page share one reload. */
export const PAGE_RELOAD_KEY = "jumpingballslive_studio_reload";

/** Whether `error` (an Error, a thrown value or a message) is a chunk that did not load. */
export function isChunkLoadFailure(error: unknown): boolean {
  if (typeof error === "string") return CHUNK_LOAD_FAILED.test(error);
  if (!error || typeof error !== "object") return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  return name === "ChunkLoadError" || (typeof message === "string" && CHUNK_LOAD_FAILED.test(message));
}

/**
 * --- review fix (page-failed) --- Whether `pathname` (the address's path, under any base path) is the studio's page,
 * /<locale>/simulator/: the one page whose skeleton (StudioSkeleton.tsx) takes the one-shot flag away again once the studio
 * has taken over.
 */
export function isStudioPath(pathname: string): boolean {
  return /\/simulator(?:\/|$)/.test(pathname);
}

/**
 * Whether the page may reload itself once for a chunk that did not load, and if so, takes the one-shot flag. Never on a page
 * that is itself a reload (`navigationType`, the navigation entry's type), never once the flag is set, and never where the
 * flag cannot be read or written (a browser that blocks site data: reading the storage property itself throws there, so it
 * comes as a getter that runs inside the try), so a page can never reload itself in a loop.
 * --- review fix (page-failed) --- The flag is the studio's page's alone (`studio`: isStudioPath of the page that reloads),
 * since only its skeleton ever takes it away: a page outside the studio that came back by its one reload left the flag set,
 * and a studio that failed later in the same tab (an address typed afterwards) got no reload from its skeleton. Outside the
 * studio the navigation type alone keeps the reload to one (the reloaded page is a reload, which never reloads itself), so
 * the flag is neither read nor set there; it still decides where the browser gives no navigation type.
 */
export function claimChunkReload(navigationType: string | undefined, storage: () => Pick<Storage, "getItem" | "setItem">, studio = true): boolean {
  if (navigationType === "reload") return false;
  if (!studio && navigationType) return true;
  try {
    const store = storage();
    if (store.getItem(PAGE_RELOAD_KEY)) return false;
    store.setItem(PAGE_RELOAD_KEY, "1");
    return true;
  } catch {
    return false;
  }
}
