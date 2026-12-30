import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { bindOneLetterWords } from "@/i18n/oneLetterWords";
import { POLISH_PROSE_NAMESPACES, polishMessages } from "@/i18n/polishSpacing";
import pl from "../messages/pl.json";

/**
 * --- polish-spacing --- No line of a Polish page ends on a one-letter word: the pages' prose gets a no-break space after each,
 * as the messages are loaded. The catalogue keeps plain spaces after them, and nothing but that one space ever changes.
 */
const NB = "\u00a0";

/** Every text of a catalogue, by its path. */
function flat(value: unknown, path = "", out: Record<string, string> = {}): Record<string, string> {
  if (typeof value === "string") out[path] = value;
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) flat(v, path ? `${path}.${k}` : k, out);
  return out;
}

describe("the space after a Polish one-letter word (polish-spacing)", () => {
  it("binds the word to the next one, at the start, after a bracket or a quote, and two in a row", () => {
    expect(bindOneLetterWords("Studio i film w przeglądarce")).toBe(`Studio i${NB}film w${NB}przeglądarce`);
    expect(bindOneLetterWords("W studiu (z cofnięciem) i „w rytmie”")).toBe(`W${NB}studiu (z${NB}cofnięciem) i${NB}„w${NB}rytmie”`);
    expect(bindOneLetterWords("i w domu, a i u nas")).toBe(`i${NB}w${NB}domu, a${NB}i${NB}u${NB}nas`);
    expect(bindOneLetterWords("Ona ma to na oku")).toBe("Ona ma to na oku");
  });

  it("binds a word to an argument or a tag, and changes nothing inside them", () => {
    expect(bindOneLetterWords("Sześć z {count} stylów")).toBe(`Sześć z${NB}{count} stylów`);
    expect(bindOneLetterWords("{n, plural, one {# klip i film} other {# klipu i filmu}} z listy")).toBe(`{n, plural, one {# klip i film} other {# klipu i filmu}} z${NB}listy`);
    expect(bindOneLetterWords('Napisz w <a href="/x y i z">oknie i mailu</a>.')).toBe(`Napisz w${NB}<a href="/x y i z">oknie i${NB}mailu</a>.`);
  });

  it("changes only that space, only in the pages' prose, and leaves the Polish catalogue itself as it was", () => {
    const before = flat(pl);
    const after = flat(polishMessages(pl));
    expect(Object.keys(after)).toEqual(Object.keys(before));
    const changed = Object.keys(before).filter((k) => after[k] !== before[k]);
    expect(changed.length).toBeGreaterThan(250);
    for (const key of changed) {
      // (only the spaces the loader itself bound are put back: a number of the catalogue may hold its own, "916\u00a0086")
      expect([...after[key]].map((c, i) => (c === NB && [...before[key]][i] === " " ? " " : c)).join(""), key).toBe(before[key]);
      expect(POLISH_PROSE_NAMESPACES as readonly string[], key).toContain(key.split(".")[0]);
    }
    // the canvas, the studio's words, what a screen reader says, what a search engine or a post reads, and the legal texts
    const kept = /^(Modes|Controls|Simulator|ClipHooks|ViralBot|Publish|Privacy|Terms|Seo|Layout)\.|^SiteRedesign\.studio\.|^Billing\.(terms|privacy)\.|canvas|aria/i;
    expect(changed.filter((k) => kept.test(k))).toEqual([]);
    expect(Object.values(before).some((text) => text.includes(NB) && /(^| )[iwzaou]\u00a0/i.test(text))).toBe(false);
  });

  it("leaves no plain space after a one-letter word in the lines a visitor meets first, plurals and tags still formatted", () => {
    const messages = polishMessages(pl);
    const t = createTranslator({ locale: "pl", messages });
    const lines = [t("SiteRedesign.hero.sub", { count: 50 }), t("SiteRedesign.footer.line"), t("Gallery.homeText", { count: 50 }), t("ModePage.index.intro", { count: 50 }), t("Billing.lede")];
    for (const line of lines) {
      expect(line).toContain(NB);
      expect(line).not.toMatch(/(^|[\s(„])[aiouwz] /i);
    }
    expect(t("ModePage.index.intro", { count: 50 })).toMatch(/^50 trybów\. /);
  });
});
