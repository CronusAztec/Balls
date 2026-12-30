import { filterSeries, kWeightingFilters, type Biquad } from "./loudness";

/**
 * --- struck --- How loud a sound is on a small speaker, as a MODEL: the K-weighted level (BS.1770, loudness.ts) of its loudest
 * 100 ms behind a 24 dB an octave high-pass at 400 Hz. It stands for a phone's speaker, which plays next to nothing of a sound
 * that lives under 300 Hz; it is no measurement of a real phone. Used where the struck set is measured
 * (scripts/fl-sound-trims.mjs writes flStruckLevels.ts with it) and in its tests, never while a sound plays.
 */

export const PHONE_HIGHPASS_HZ = 400;
export const PHONE_WINDOW_SEC = 0.1;

/** A high-pass biquad (RBJ) of quality `q`. */
function highpass(hz: number, q: number, rate: number): Biquad {
  const w = (2 * Math.PI * hz) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const c = Math.cos(w);
  const a0 = 1 + alpha;
  return { b0: (1 + c) / 2 / a0, b1: -(1 + c) / a0, b2: (1 + c) / 2 / a0, a1: (-2 * c) / a0, a2: (1 - alpha) / a0 };
}

/** The loudest `PHONE_WINDOW_SEC` of `channels` (LUFS): behind the phone's high-pass, or (`full`) as it is. −Infinity for silence. */
export function loudestWindow(channels: readonly Float32Array[], rate: number, full = false): number {
  const len = channels.reduce((m, c) => Math.max(m, c.length), 0);
  const win = Math.max(1, Math.round(PHONE_WINDOW_SEC * rate));
  const sum = new Float64Array(len + win);
  // (a fourth-order Butterworth: two sections)
  const filters = [...kWeightingFilters(rate), ...(full ? [] : [highpass(PHONE_HIGHPASS_HZ, 0.5412, rate), highpass(PHONE_HIGHPASS_HZ, 1.3066, rate)])];
  for (const c of channels) {
    const y = filterSeries(c, filters);
    for (let i = 0; i < y.length; i++) sum[i] += y[i] * y[i];
  }
  let run = 0;
  let best = 0;
  for (let i = 0; i < sum.length; i++) {
    run += sum[i] - (i >= win ? sum[i - win] : 0);
    if (run > best) best = run;
  }
  return best > 0 ? -0.691 + 10 * Math.log10(best / win) : -Infinity;
}
