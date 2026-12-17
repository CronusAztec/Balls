import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import pl from "../messages/pl.json";
import es from "../messages/es.json";

/**
 * --- tone-sweep --- (round five, M1.1) The tool says what it does, never what an audience will do. No message in any
 * language holds one of the phrases the tone sweep took out: a "viral format", "the accounts that go viral", a "virality
 * playbook", viewers who "scroll away", "decide" or need "a reason to stay", a clip that will "do better than" another,
 * "when your audience is online" and "a skip and a rewatch", in their Polish and Spanish forms too. There is no exception
 * list: the bare phrase "go viral" is not on it, as the Disclaimer rightly says the site does not promise that.
 */

type Locale = "en" | "pl" | "es";
const CATALOGS: Record<Locale, unknown> = { en, pl, es };

const CLAIMS: Record<Locale, string[]> = {
  en: ["viral format", "accounts that go viral", "virality playbook", "scroll away", "do better than", "audience is online", "viewers decide", "reason to stay", "a skip and a rewatch"],
  pl: ["viralowy format", "kont, które robią zasięgi", "poradniku o wiralności", "przewiną dalej", "działa lepiej niż", "widzowie są online", "widzów decyduje", "powód, by zostać", "czy ktoś przewinie"],
  es: ["formato viral", "cuentas que se vuelven virales", "guía de viralidad", "sigue deslizando", "funcionan mejor que", "público está conectado", "la mayoría decide", "motivo para quedarse", "saltar el vídeo y volver a verlo"],
};

/** Every string of a catalog with its dotted key. */
function flatten(node: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (typeof node === "string") out[prefix] = node;
  else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

describe("claims about the audience (tone sweep)", () => {
  it("names the same nine phrases in every language", () => {
    for (const locale of Object.keys(CLAIMS) as Locale[]) expect([locale, CLAIMS[locale].length]).toEqual([locale, 9]);
  });

  it("no message in en, pl or es says what viewers or the platforms will do", () => {
    const found: string[] = [];
    for (const locale of Object.keys(CATALOGS) as Locale[]) {
      for (const [key, text] of Object.entries(flatten(CATALOGS[locale]))) {
        for (const phrase of CLAIMS[locale]) if (text.toLowerCase().includes(phrase.toLowerCase())) found.push(`${locale} ${key}: "${phrase}"`);
      }
    }
    expect(found).toEqual([]);
  });

  // --- tone-sweep --- (round five, M1 review) Rule 3: no other creator's reel. Controls.reDesc lost "after the loop family's
  // oldest reel" in M1.1, and the Spiral look's tip still called itself "the reel's look", a reel the panel no longer names.
  it("names no other creator's reel in Ring Escape's panel: its look's tip says what the look is", () => {
    const REEL: Record<Locale, RegExp> = { en: /\breel/i, pl: /z filmu/i, es: /del vídeo/i };
    const found: string[] = [];
    let keys = 0;
    for (const locale of Object.keys(CATALOGS) as Locale[]) {
      for (const [key, text] of Object.entries(flatten(CATALOGS[locale]))) {
        if (!/^Controls\.re[A-Z]/.test(key)) continue;
        keys++;
        if (REEL[locale].test(text)) found.push(`${locale} ${key}: ${text}`);
      }
    }
    expect(keys).toBeGreaterThanOrEqual(12); // (four keys a language)
    expect(found).toEqual([]);
  });

  it("keeps the Disclaimer's own words: the site does not promise a clip goes viral", () => {
    expect(en.Disclaimer.noGuarantee.content.toLowerCase()).toContain("go viral");
  });
});
