/**
 * --- struck --- The one short room every blow of the set "struck" shares (flMixer.ts sends to it): a stereo impulse response
 * computed from fixed seeds, so the page and every export hear the same room. 8 ms before it answers, decayed by 60 dB in
 * about 0.4 s, dark (a one-pole low-pass) and without its lowest octaves, which would only blur the blows. Its energy is 1.
 */

export const FL_STRUCK_ROOM_SEC = 0.42;
const PRE_SEC = 0.008;
const TAU_SEC = 0.06;
const SEEDS = [0x2f6e2b1, 0x5bd1e99] as const;

/** The two channels of the room at `rate` Hz. */
export function flStruckRoom(rate: number): [Float32Array, Float32Array] {
  const make = (seed: number): Float32Array => {
    const n = Math.max(1, Math.round(FL_STRUCK_ROOM_SEC * rate));
    const pre = Math.round(PRE_SEC * rate);
    const out = new Float32Array(n);
    const low = 1 - Math.exp((-2 * Math.PI * 3200) / rate);
    const high = 1 - Math.exp((-2 * Math.PI * 220) / rate);
    let s = seed >>> 0;
    let a = 0;
    let b = 0;
    let energy = 0;
    for (let i = pre; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      a += low * ((s / 4294967296) * 2 - 1 - a);
      b += high * (a - b);
      // (the last 40 ms fade out: no edge at the end of the buffer)
      const v = (a - b) * Math.exp(-(i - pre) / (TAU_SEC * rate)) * Math.min(1, (n - i) / (0.04 * rate));
      out[i] = v;
      energy += v * v;
    }
    const k = 1 / Math.sqrt(Math.max(1e-12, energy));
    for (let i = pre; i < n; i++) out[i] *= k;
    return out;
  };
  return [make(SEEDS[0]), make(SEEDS[1])];
}
