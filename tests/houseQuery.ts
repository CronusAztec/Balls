import { expect } from "vitest";
import { settingsFromSearchParams } from "@/lib/settings";
import { isThemeIntact } from "@/lib/themes";

/*
 * --- plate-redesign --- A start look's link is its run plus the house look, Plate (lib/studioLooks.ts startSettings). The tests
 * that pin a mode's start link pin both: this checks that the query opens the page in Plate with every one of the theme's
 * colours, and returns the rest of the query, which the test then compares with the run it has always pinned.
 */

/** The link keys of the house look: the theme's and the question's (`hk`). (A key whose value is the mode's own default is left out of a link, as every key is). */
const LOOK_KEYS = ["theme", "bgt", "bg1", "bg2", "bc", "bc2", "cc", "lc", "rwalls", "rball", "rlines", "ps", "trc", "hk"] as const;

/** The query without its look, which must be the house look's, whole and nothing else, with the mode's question on. */
export function runQueryOf(query: string): string {
  const params = new URLSearchParams(query);
  const opened = settingsFromSearchParams(params);
  expect([query, opened.themeId, isThemeIntact(opened)]).toEqual([query, "plate", true]);
  expect([params.get("theme"), params.get("bg1"), params.get("bc"), params.get("cc"), params.get("lc")], query).toEqual(["plate", "#0b0b0d", "#ff5a36", "#e9e7e0", "#e9e7e0"]);
  expect(params.get("hk"), `${query} says the mode's question`).toBe("1");
  for (const key of LOOK_KEYS) params.delete(key);
  return params.toString();
}
