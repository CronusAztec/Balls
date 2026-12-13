/*
 * --- blueprint-catalog-m23 --- Catalog: Wake the Sleepers (battle). A box holds a still crowd of grey sleepers (41 by
 * default) and two wakers, one red and one blue, that fly in from the left and the right. A touch may wake a sleeper (a
 * seeded chance, 18 %): it pops out in the colour of the ball that woke it, flies off and wakes others for that colour. A
 * sleeper that sleeps through the touch is only nudged and settles again (every 0.25 s the sleepers keep a fifth of their
 * speed). Awake balls of the two colours never convert each other. When nobody sleeps, the colour with more balls wins: the
 * crowd is always odd (the slider steps by 2), so a tie cannot happen. The awake keep one pace, which rises with the clock
 * and more when only a few sleepers are left, so the last sleeper cannot hide in a corner for long. Heard: a touch (a note a
 * colour), each wake (a merge chord) and the wall bounces; the sleepers' clashes are not.
 * The box has no exits and turns no wall, so the run takes no trigonometry: Node and Chromium play the same run of a seed.
 * --- lab-lastin-spawn --- (round four M2 review) The crowd starts apart, at 'scatter' as Last One In's: at 'random' two
 * sleepers overlapped on all of seeds 1-100 (877 pairs, as deep as 17.9 px); at 'scatter' none do on the ready frame, at every
 * slider value. Past 48 the slider's top values place the rest a step or two later, in a fuller box, where scatter's 16 draws
 * ran out on 2 of 100 seeds (seed 36 at 53-61, seed 20 at 59 and 61: one pair each, up to 9.9 px deep).
 * The wakers still fly in from the sides on the first step, where one lands on a sleeper on 61 of 100 seeds (its first touch).
 * Measured (round four M2 review, the finder's engine): seeds 1-100 end by 27 s in each of the 800 × 450, 450 × 450 and
 * 450 × 800 worlds (median 16.05, 16.5 and 16.58 s; 11-23.43 s in all), every one by its finish rule, RED and BLUE about half
 * each (51, 50 and 47 RED), and Chromium plays the same run as Node on all 300.
 */
export const sleepers = {
  v: 1,
  meta: { name: "Wake the Sleepers", description: "A touch can wake a sleeping ball, and it wakes up on your side. When nobody sleeps, the bigger colour wins.", family: "battle", author: "builtin" },
  arena: { shape: "box", size: 0.9 },
  bodies: [
    { id: "sleeper", radius: 9, color: 5, team: 5 },
    { id: "red", radius: 10, color: 0, team: 0 },
    { id: "blue", radius: 10, color: 1, team: 1 },
  ],
  vars: [
    { id: "total", start: 41 },
    { id: "red", start: 1 },
    { id: "blue", start: 1 },
  ],
  // the whole crowd at once, apart: five spawners of eight on the first step, and a sixth for the rest, eight a firing (n is its
  // firing, 1 the first): 41 sleepers take one more, the slider's 61 three; the two wakers come in by the start rule
  spawners: [
    { body: "sleeper", at: "scatter", count: "max(0, min(8, total))", speed: 0 },
    { body: "sleeper", at: "scatter", count: "max(0, min(8, total - 8))", speed: 0 },
    { body: "sleeper", at: "scatter", count: "max(0, min(8, total - 16))", speed: 0 },
    { body: "sleeper", at: "scatter", count: "max(0, min(8, total - 24))", speed: 0 },
    { body: "sleeper", at: "scatter", count: "max(0, min(8, total - 32))", speed: 0 },
    { body: "sleeper", at: "scatter", count: "max(0, min(8, total - 32 - 8 * n))", speed: 0, everySec: 0.02, maxTotal: 400 },
  ],
  rules: [
    { when: "start", do: [{ act: "spawn", body: "red", count: 1, at: "left", speed: 240, dir: "right" }, { act: "spawn", body: "blue", count: 1, at: "right", speed: 240, dir: "left" }] },
    // a touch may wake the sleeper: it pops out in the waker's colour, and the colour counts one more
    { when: "ballHit", of: "sleeper", with: "red", chance: 0.18, do: [{ act: "spawn", body: "red", count: 1, at: "self", speed: 200, dir: "out" }, { act: "remove", target: "self" }, { act: "var", id: "red", op: "add", value: 1 }, { act: "fx", kind: "burst" }] },
    { when: "ballHit", of: "sleeper", with: "blue", chance: 0.18, do: [{ act: "spawn", body: "blue", count: 1, at: "self", speed: 200, dir: "out" }, { act: "remove", target: "self" }, { act: "var", id: "blue", op: "add", value: 1 }, { act: "fx", kind: "burst" }] },
    { when: "ballHit", of: "sleeper", with: "red", do: [{ act: "sound", voice: "hit", pitch: 0 }] },
    { when: "ballHit", of: "sleeper", with: "blue", do: [{ act: "sound", voice: "hit", pitch: 2 }] },
    // a sleeper that was only nudged settles again; the awake keep the pace (faster with the clock, and when few sleep)
    { when: "timer", sec: 0.25, of: "sleeper", do: [{ act: "speed", target: "all", scale: 0.2 }] },
    { when: "timer", sec: 0.25, of: "red", do: [{ act: "speed", target: "all", scale: "(200 + 4 * t) * (1 + 0.2 * max(0, red + blue - total + 1)) / max(speed, 1)" }] },
    { when: "timer", sec: 0.25, of: "blue", do: [{ act: "speed", target: "all", scale: "(200 + 4 * t) * (1 + 0.2 * max(0, red + blue - total + 1)) / max(speed, 1)" }] },
  ],
  finish: { any: [{ when: "count", what: "balls", of: "sleeper", atMost: 0, say: "{winner} WOKE MORE" }], winner: "mostBalls", timeoutSec: 60, timeoutSay: "{winner} LEADS" },
  hud: [
    { show: "red", label: "red" },
    { show: "blue", label: "blue" },
  ],
  look: { palette: ["#ff4d6d", "#4dabf7", "#51cf66", "#ffd43b", "#b197fc", "#6b7385"], teamNames: ["RED", "BLUE", "GREEN", "GOLD", "PURPLE", "GREY"], rim: 4, trail: false },
  sound: { scale: "pentatonic", root: 7, voices: { ballHit: "none", wallHit: "hit", spawn: "merge" } },
  params: [{ id: "total", label: "sleepers", at: "vars[0].start", min: 31, max: 61, step: 2 }],
} as const;
