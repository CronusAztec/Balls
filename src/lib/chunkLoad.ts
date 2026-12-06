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
 * Whether the page may reload itself once for a chunk that did not load, and if so, takes the one-shot flag. Never on a page
 * that is itself a reload (`navigationType`, the navigation entry's type), never once the flag is set, and never where the
 * flag cannot be read or written (a browser that blocks site data: reading the storage property itself throws there, so it
 * comes as a getter that runs inside the try), so a page can never reload itself in a loop.
 */
export function claimChunkReload(navigationType: string | undefined, storage: () => Pick<Storage, "getItem" | "setItem">): boolean {
  if (navigationType === "reload") return false;
  try {
    const store = storage();
    if (store.getItem(PAGE_RELOAD_KEY)) return false;
    store.setItem(PAGE_RELOAD_KEY, "1");
    return true;
  } catch {
    return false;
  }
}
