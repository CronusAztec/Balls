/**
 * --- plate-redesign --- The three frames of "How a clip is made" (src/components/site/HowItWorks.tsx): each page language has its
 * own, since the clip's question and verdict are words, and the times printed beside them are the seconds they were taken at.
 */
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import sharp from "sharp";

const root = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

describe("the frames of How a clip is made", () => {
  const drawn = /const FRAMES = \{ start: (\d+), middle: (\d+), verdict: (\d+) \}/.exec(read("scripts/generate-home-frames.mjs"));

  it("prints the seconds the script takes them at", () => {
    const shown = [...read("src/components/site/HowItWorks.tsx").matchAll(/file: "(\w+)", at: "0:(\d\d)"/g)].map(([, file, at]) => [file, Number(at)]);
    expect(shown).toEqual([
      ["start", Number(drawn?.[1])],
      ["middle", Number(drawn?.[2])],
      ["verdict", Number(drawn?.[3])],
    ]);
  });

  for (const locale of ["en", "pl", "es"])
    it(`has all three in ${locale}, 540 x 960 and under 40 KB`, async () => {
      for (const name of ["start", "middle", "verdict"]) {
        const file = path.join(root, "public", "home", locale, `classic-${name}.webp`);
        expect(fs.statSync(file).size, file).toBeLessThan(40 * 1024);
        const { width, height } = await sharp(file).metadata();
        expect([width, height], file).toEqual([540, 960]);
      }
    });
});
