/*
 * --- plate-redesign --- What the tests of the clip's house look measure with, and nothing the product draws with: the
 * contrast of two colours, and the numbers a clip's feed strength is judged by (the build's decision 11).
 */
import { clipLuminance } from "@/lib/clipLook";

/** WCAG contrast of two "#rrggbb" colours. */
export function clipContrast(a: string, b: string): number {
  const la = clipLuminance(a);
  const lb = clipLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * What `analyse` has to measure on a clip in the look: a first motion no later than `firstMotionSec`, and a mean motion of
 * at least `meanMotion` or `share` of the same link's old look, whichever is lower.
 */
export const HOUSE_FEED = { firstMotionSec: 1.5, meanMotion: 0.009, share: 0.75 } as const;

/** The mean motion a clip has to reach, given the same link's mean in the old look (missing or not a number: the fixed floor). */
export function houseFeedTarget(oldMean?: number | null): number {
  const old = typeof oldMean === "number" && Number.isFinite(oldMean) && oldMean >= 0 ? oldMean : Infinity;
  return Math.min(HOUSE_FEED.meanMotion, HOUSE_FEED.share * old);
}

/** Whether a measured clip reaches the feed targets: each of the two, so a hand-over can say which one is short. */
export function houseFeedReached(measured: { meanMotion: number; firstMotionSec: number | null }, oldMean?: number | null): { mean: boolean; first: boolean } {
  return {
    mean: measured.meanMotion >= houseFeedTarget(oldMean),
    first: measured.firstMotionSec !== null && measured.firstMotionSec >= 0 && measured.firstMotionSec <= HOUSE_FEED.firstMotionSec,
  };
}
