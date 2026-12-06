import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { CHUNK_LOAD_FAILED, PAGE_RELOAD_KEY, claimChunkReload, isChunkLoadFailure } from "@/lib/chunkLoad";
import { STUDIO_RELOAD_KEY } from "@/components/simulator/studio/StudioSkeleton";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/*
 * --- page-failed --- (round three S3.2) A script of the site that did not arrive: the locale error page reloads once for
 * one, then shows a card in the visitor's language with Try again (src/app/[locale]/error.tsx), and the fast export says its
 * code did not load (FastExportSection.tsx). The browser side is proven by the smoke suite (pages, fast-render).
 */

const ROOT = path.join(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

/** A sessionStorage stand-in: `throws` as a browser that blocks site data does on reading the property itself. */
function storage(initial: Record<string, string> = {}, throws = false) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    get: () => {
      if (throws) throw new DOMException("Access is denied for this document.", "SecurityError");
      return { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    },
  };
}

describe("a chunk that did not load", () => {
  it("is webpack's ChunkLoadError or a message in its or the CSS loader's words, and nothing else", () => {
    const webpack = Object.assign(new Error("Loading chunk 4893 failed.\n(error: http://localhost:3113/smoke/_next/static/chunks/4893.a1cd68a6e2e7.js)"), { name: "ChunkLoadError" });
    expect(isChunkLoadFailure(webpack)).toBe(true);
    expect(isChunkLoadFailure(Object.assign(new Error("anything"), { name: "ChunkLoadError" }))).toBe(true);
    expect(isChunkLoadFailure(new Error("Loading chunk app/[locale]/simulator/page-0b1c failed.\n(missing: x)"))).toBe(true);
    expect(isChunkLoadFailure(new Error("Loading CSS chunk 12 failed.\n(/smoke/_next/static/css/12.css)"))).toBe(true);
    // the fast export keeps only the message (Simulator.tsx): the same words as a string
    expect(isChunkLoadFailure("Loading chunk 803 failed.\n(error: http://x/_next/static/chunks/803.js)")).toBe(true);
    for (const other of [new TypeError("Cannot read properties of undefined (reading 'x')"), new Error("Encoder failed"), "Failed to fetch", "", null, undefined, 42, {}, { message: 7 }]) expect(isChunkLoadFailure(other), String(other)).toBe(false);
    expect(CHUNK_LOAD_FAILED.test("Loading chunks failed")).toBe(false);
  });

  it("reloads the page once: never on a reload, never once the flag is set, never where storage is blocked", () => {
    const fresh = storage();
    expect(claimChunkReload("navigate", fresh.get)).toBe(true);
    expect(fresh.store.get(PAGE_RELOAD_KEY)).toBe("1");
    expect(claimChunkReload("navigate", fresh.get)).toBe(false); // the flag is taken: the second failure shows the card
    expect(claimChunkReload(undefined, storage().get)).toBe(true); // a browser without navigation timing
    expect(claimChunkReload("back_forward", storage().get)).toBe(true);
    const reloaded = storage();
    expect(claimChunkReload("reload", reloaded.get)).toBe(false);
    expect(reloaded.store.size).toBe(0);
    expect(claimChunkReload("navigate", storage({ [PAGE_RELOAD_KEY]: "1" }).get)).toBe(false);
    expect(claimChunkReload("navigate", storage({}, true).get)).toBe(false);
  });

  it("shares the studio skeleton's one-shot flag, so the skeleton and the error page reload once between them", () => {
    expect(PAGE_RELOAD_KEY).toBe(STUDIO_RELOAD_KEY);
  });
});

describe("the locale error page", () => {
  const page = read("src/app/[locale]/error.tsx");

  it("is a client component that reports the error to the window before anything else, then reloads once or draws the card", () => {
    expect(page).toMatch(/^"use client";/);
    const effect = page.slice(page.indexOf("useEffect(() => {"));
    expect(effect.indexOf("window.reportError(error)")).toBeGreaterThan(0);
    expect(effect.indexOf("window.reportError(error)")).toBeLessThan(effect.indexOf("claimChunkReload("));
    expect(effect).toContain("isChunkLoadFailure(error) && claimChunkReload(navigationType(), () => window.sessionStorage)) window.location.reload();");
    expect(page).toContain('data-testid="page-failed"');
    expect(page).toContain('t("pageFailed")');
    expect(page).toContain('t("offlineRetry")');
  });

  it("has its line and the fast export's load line in every language", () => {
    for (const [locale, messages] of Object.entries({ en, pl, es })) {
      expect(messages.Pwa.pageFailed, locale).toMatch(/\S/);
      expect(messages.FastExport.errorLoad, locale).toMatch(/\S/);
      expect(messages.FastExport.errorLoad, locale).not.toMatch(/\{/);
    }
    expect(en.Pwa.pageFailed).toBe("This page did not load. Check your connection and try again.");
    expect(en.FastExport.errorLoad).toBe("Fast export did not load. Check your connection and tap again. Record Video still works.");
  });

  it("is what the fast export's status line shows for a chunk that did not load, and only then", () => {
    const section = read("src/components/simulator/sections/FastExportSection.tsx");
    expect(section).toContain('message: isChunkLoadFailure(state.message) ? t("errorLoad") : t("error", { message: state.message })');
  });
});
