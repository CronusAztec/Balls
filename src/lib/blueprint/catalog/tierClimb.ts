/*
 * --- blueprint --- Catalog: Tier Climb (merge). Orbs rain into a bowl; two orbs of the same tier that touch merge into one
 * of the next tier, bigger and in the next colour, with a note a step higher. The run ends when an orb reaches tier 8.
 * --- review fix (blueprint) --- The sliders stay where the game can end: a tier-n orb takes 2^(n−1) orbs and the rain
 * stops at 400 (the ball ceiling), so tier 8 (128) is the highest it reaches – tier 9 never did on any seed – and tier 6
 * the lowest that lasts a clip (tier 5 is over in 3 s); a rain slower than an orb every 0.25 s, or gravity under 200, left
 * a seed short of the target at the timeout.
 * --- tierclimb-stall --- (round four, lab-tierclimb-stall) A bowl that goes still ends the run: once no two orbs have
 * merged for five ticks of a 1 s clock ("quiet", set back to 0 by every merge), the top tier is the result. Before, 8 of 600
 * runs of the defaults (seeds 1-200 in the 800 × 450, 450 × 450 and 450 × 800 worlds) ran to the 120 s timeout: the rain is
 * over at 31.9 s and their last merge came by 34.4 s, so the bowl stood still for 86 s under "TOP TIER 7"; they end at
 * 37-39 s now, 4.0-4.9 s after their last merge. A plain 36 s timeout would have cut the slider's slow rain (an orb every
 * 0.25 s ends by itself at up to 101.7 s), so the timeout stays. The longest stretch without a merge in a run that ends by
 * itself is 1.3 s at the defaults and 2.9 s at the sliders' slowest corner (rain 0.25 s, gravity 200), under the 4 s the
 * clock needs: every such run, at the defaults and at each slider's ends, plays exactly as before (the same end step,
 * verdict, sounds and balls; Node and Chromium alike). Only a rain typed far past the slider (an orb every 0.75 s) still
 * falls through 4-5 s without a merge: 31 of the 579 of its runs that ran to the timeout end sooner there.
 */
export const tierClimb = {
  v: 1,
  meta: { name: "Tier Climb", description: "Orbs rain down and two of a tier merge into the next. The first to the target tier ends it.", family: "rhythm", author: "builtin" },
  arena: { shape: "circle", size: 0.92, restitution: 0.55, gravity: { x: 0, y: 520 } },
  bodies: [{ id: "orb", radius: 9, color: 0 }],
  vars: [{ id: "quiet" }],
  spawners: [{ body: "orb", at: "top", count: 1, speed: 80, dir: "down", everySec: 0.08, maxTotal: 400 }],
  rules: [
    { when: "ballHit", with: "sameTier", do: [{ act: "merge", scale: 1.24 }, { act: "recolor", color: "tier" }] },
    // --- tierclimb-stall --- the bowl's quiet clock: every merge sets it back to 0, every second adds 1
    { when: "ballHit", with: "sameTier", do: [{ act: "var", id: "quiet", op: "set", value: 0 }] },
    { when: "timer", sec: 1, do: [{ act: "var", id: "quiet", op: "add", value: 1 }] },
  ],
  finish: {
    any: [
      { when: "tier", atLeast: 8, say: "TIER {tier} REACHED" },
      { when: "count", what: "quiet", atLeast: 5, say: "TOP TIER {tier}" }, // --- tierclimb-stall --- (a bowl still for 4-5 s)
    ],
    timeoutSec: 120,
    timeoutSay: "TOP TIER {tier}",
  },
  hud: [{ show: "tier", label: "top tier" }, { show: "balls", label: "orbs" }],
  look: { palette: ["#ff4d6d", "#ff922b", "#ffd43b", "#51cf66", "#22d3ee", "#b197fc"] },
  sound: { scale: "pentatonic", root: 5, voices: { ballHit: "none", wallHit: "none" } },
  params: [
    { id: "target", label: "target tier", at: "finish.any[0].atLeast", min: 6, max: 8, step: 1 },
    { id: "rain", label: "seconds per orb", at: "spawners[0].everySec", min: 0.04, max: 0.25, step: 0.01 },
    { id: "gravity", label: "gravity", at: "arena.gravity.y", min: 200, max: 1200, step: 20 },
  ],
} as const;
