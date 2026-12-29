import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { pageSeconds, pageWritten, withPageNumbers } from "@/lib/pageNumbers";

// --- plate-redesign --- the studio's seconds in the page's own way: "28.4s" in English, "28,4 s" (a no-break space) in Polish and Spanish

const NBSP = "\u00a0";
const messages = (l: string) => JSON.parse(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8"));

describe("numbers in the page's own way", () => {
  it("writes a second with the language's decimal mark and its space before the unit", () => {
    expect(pageSeconds("28.4", "en")).toBe("28.4s");
    expect(pageSeconds(30, "en")).toBe("30s");
    expect(pageSeconds("28.4", undefined)).toBe("28.4s");
    for (const l of ["pl", "es"]) {
      expect(pageSeconds("28.4", l)).toBe(`28,4${NBSP}s`);
      expect(pageSeconds(30, l)).toBe(`30${NBSP}s`);
      expect(pageSeconds("1:04.0", l)).toBe("1:04,0");
    }
    expect(pageSeconds("1:04.0", "en")).toBe("1:04.0");
  });

  it("writes a slider's words the same way, and leaves sizes and names alone", () => {
    expect(pageWritten("0.75s", "pl")).toBe(`0,75${NBSP}s`);
    expect(pageWritten("1.5×", "es")).toBe("1,5×");
    expect(pageWritten("9:16", "pl")).toBe("9:16");
    expect(pageWritten("30 st/s", "pl")).toBe("30 st/s");
    expect(pageWritten("0.75s", "en")).toBe("0.75s");
  });

  it("turns only the values written as decimals", () => {
    const t = withPageNumbers((key: string, values?: Record<string, unknown>) => `${key} ${JSON.stringify(values)}`, "pl");
    expect(t("k", { a: "28.4", b: 3, c: "v1.2", d: "1.2.3" })).toBe('k {"a":"28,4","b":3,"c":"v1.2","d":"1.2.3"}');
  });

  it("reads right in the catalogues: the run-end line and the finder's button", () => {
    for (const [l, over] of [["en", "28.4s"], ["pl", `28,4${NBSP}s`], ["es", `28,4${NBSP}s`]]) {
      const t = withPageNumbers(createTranslator({ locale: l, messages: messages(l) }) as unknown as (key: string, values?: Record<string, unknown>) => string, l);
      expect(t("Simulator.runOver", { seconds: "28.4" }).endsWith(over), l).toBe(true);
      expect(t("Controls.findDurationSimulation", { duration: 18 }), l).toContain(l === "en" ? "18s" : `18${NBSP}s`);
      expect(t("Controls.findDurationSimulation", { duration: 27.5 }), l).toContain(l === "en" ? "27.5s" : `27,5${NBSP}s`);
      expect(t("Simulator.canvasRingsOut", { rings: 7, time: "17.3" }), l).toContain(l === "en" ? "17.3s" : "17,3 s");
    }
  });

  it("no Polish or Spanish line sticks the unit to the number", () => {
    for (const l of ["pl", "es"]) expect(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8").match(/\}s(?!\p{L})/gu), l).toBeNull();
  });
});
