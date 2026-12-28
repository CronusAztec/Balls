import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, Page } from "playwright";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";
import { FONT_FACES, FONT_FAMILY } from "@/app/fonts";

/*
 * --- review fix (blueprint) --- The Mode Lab card's name reads in full next to its family tag in every language. The poster card
 * (it was src/components/site/PosterCard.tsx) put the name in the ui face (500, 14 px) and the tag in the mono face (12 px, upper case,
 * 0.08em tracking). (--- plate-redesign --- Both are the site's one family now, Archivo: the tag at 400, the name at 500.) It was one line with the name cut by an ellipsis: "Laboratorium trybów" next to LABORATORIUM, and "Laboratorio
 * de modos" next to LABORATORIO, took 243 px and read "Laboratorium t…" at every desktop width, so the tag became "Lab" and Spanish
 * says "Lab de modos". (--- mode-shelves --- Since the site lane's shelves the tag sits on a small line of its own above the name,
 * on phones too, and a long name wraps instead of ending in an ellipsis, so neither is cut at any width.) (--- plate-redesign ---
 * The poster card is gone: the wall and the picker are ruled rows, wider than any card was, with the tag at the row's end in 13 px
 * and no tracking. The bound stays the old card's, stricter than the rows need.) The check keeps the old
 * card's bound, which is stricter: the name, the 12 px between and the tag on one line of the narrowest wall card at 640 px (the
 * modes wall: a 24 px gutter each side, three columns 16 px apart, (640 − 2 × 24 − 2 × 16) / 3 ≈ 186.7 px) and of the Change mode
 * picker's ((608 − 2 × 24 − 12 − 2 × 16) / 3 = 172 px), and the name alone on a phone's two columns at 360 px
 * ((328 − 2 × 16 − 16) / 2 = 140 px). The text is measured in Chromium with the site's own font files (src/app/fonts.ts, each with
 * its unicode range); the check is skipped when Chromium cannot start (a failure with JBL_REQUIRE_BROWSER=1).
 */

const ROOT = path.resolve(__dirname, "..");
/** The narrowest cards that show the family tag (the modes wall and the studio's picker at 640 px), and the room between the name and the tag. */
const NARROWEST_CARDS_PX = { wall: (640 - 2 * 24 - 2 * 16) / 3, picker: (Math.min(960, 640 - 32) - 2 * 24 - 12 - 2 * 16) / 3 };
const NAME_TAG_GAP_PX = 12;
/** The narrowest card a phone shows (the picker at 360 px, two columns): the name alone, without the tag. */
const PHONE_CARD_PX = (Math.min(960, 360 - 32) - 2 * 16 - 16) / 2;

type Messages = { Modes: { blueprint: { name: string } }; SiteRedesign: { families: Record<string, string> } };
const LOCALES: [string, Messages][] = [
  ["en", en as unknown as Messages],
  ["pl", pl as unknown as Messages],
  ["es", es as unknown as Messages],
];

/** The site's font files with their unicode ranges, weights and widths, as src/app/fonts.ts declares the faces of its family. */
function siteFonts(): { file: string; range: string; weight: string; stretch: string; data: string }[] {
  return FONT_FACES.filter((f) => f.family === FONT_FAMILY).map((f) => ({ file: f.file, range: f.range, weight: f.weight, stretch: f.stretch, data: fs.readFileSync(path.join(ROOT, "src", "fonts", f.file)).toString("base64") }));
}

describe("the Mode Lab card, measured in Chromium with the site's fonts", () => {
  let browser: Browser | null = null;
  let page: Page | null = null;

  beforeAll(async () => {
    try {
      const fonts = siteFonts();
      expect(fonts.map((f) => f.file)).toEqual(["archivo-latin-wdth-normal.woff2", "archivo-latin-ext-wdth-normal.woff2", "ampersand-hanken.woff2"]);
      const { chromium } = await import("playwright");
      browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
      page = await browser.newPage();
      await page.setContent("<!doctype html><html><body></body></html>");
      // every file as its own face of the one family, with the range, the weights and the widths the site gives it
      await page.evaluate(async (list) => {
        for (const f of list) {
          const face = new FontFace("SiteUi", `url(data:font/woff2;base64,${f.data})`, { unicodeRange: f.range, weight: f.weight, stretch: f.stretch });
          await face.load();
          document.fonts.add(face);
        }
      }, fonts);
    } catch (err) {
      // --- ai-guard --- JBL_REQUIRE_BROWSER=1 (the core guard sets it) makes a missing Chromium a failure, never a silent skip
      if (process.env.JBL_REQUIRE_BROWSER === "1") throw new Error(`JBL_REQUIRE_BROWSER=1: Chromium did not start for the Mode Lab card check: ${String(err)}`);
      console.warn("Chromium is not available – the Mode Lab card check is skipped:", err);
      await browser?.close().catch(() => undefined);
      browser = null;
      page = null;
    }
  }, 120000);
  afterAll(async () => {
    await browser?.close();
  });

  it("fits the card's name and its family tag on one line of the narrowest wall and picker card, and the name alone on a phone, in English, Polish and Spanish", async (ctx) => {
    if (!page) return ctx.skip();
    const texts = LOCALES.map(([locale, m]) => ({ locale, name: m.Modes.blueprint.name, tag: m.SiteRedesign.families.lab }));
    const widths = await page.evaluate((list) => {
      const span = document.createElement("span");
      document.body.appendChild(span);
      const width = (text: string, css: string) => {
        span.style.cssText = `white-space:nowrap;${css}`;
        span.textContent = text;
        return span.getBoundingClientRect().width;
      };
      return list.map((x) => ({
        name: width(x.name, "font-family:SiteUi;font-weight:500;font-size:14px;letter-spacing:normal"),
        tag: width(x.tag, "font-family:SiteUi;font-weight:400;font-size:12px;letter-spacing:0.08em;text-transform:uppercase"),
        loaded: document.fonts.check("500 14px SiteUi", x.name) && document.fonts.check("400 12px SiteUi", x.tag.toUpperCase()),
      }));
    }, texts);
    // (the faces loaded – the browser says so – and Archivo's L, A and B at weight 400 and its normal width are 0.536, 0.682
    // and 0.698 em (--- plate-redesign --- the mono face's were 0.6 em each), plus the tracking of each, so LAB is about
    // 25.9 px. A Chromium without subpixel text positioning, like the CI runner's, rounds each advance to a whole pixel,
    // so the word may come out up to half a pixel a letter narrower or wider.)
    expect(widths.map((w) => w.loaded)).toEqual(texts.map(() => true));
    expect(Math.abs(widths[0].tag - ((0.536 + 0.682 + 0.698) * 12 + 3 * 0.08 * 12))).toBeLessThanOrEqual(3 * 0.5);
    expect([NARROWEST_CARDS_PX.wall, NARROWEST_CARDS_PX.picker, PHONE_CARD_PX].map((w) => Math.round(w * 10) / 10)).toEqual([186.7, 172, 140]);
    texts.forEach((x, i) => {
      const line = Math.round((widths[i].name + NAME_TAG_GAP_PX + widths[i].tag) * 10) / 10;
      const name = Math.round(widths[i].name * 10) / 10;
      const fits = { wall: line <= NARROWEST_CARDS_PX.wall, picker: line <= NARROWEST_CARDS_PX.picker, phone: name <= PHONE_CARD_PX };
      expect({ ...x, fits, line, name }).toEqual({ ...x, fits: { wall: true, picker: true, phone: true }, line, name });
    });
  });
});
