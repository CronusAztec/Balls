/*
 * --- blueprint-catalog-m23 --- Catalog: Bar Jump (rhythm). Four balls in four colours rest on the floor of a box under a
 * band of neon bricks, six rows of eight. On each of the song's twelve bars every ball stops and leaps together, straight up
 * with a sideways drift of its own; a brick it hits breaks and plays its column's note. Break every brick before the song
 * ends (the thirteenth bar), CEILING DOWN; or the bricks hold, BRICKS LEFT: n. The song is counted in bars, so the tempo
 * slider changes its pace, not its number of jumps (the HUD counts them down). Heard: the beat (a tick), the bar (a chord),
 * the bricks' hits and breaks; the walls and the balls' clashes are not.
 * The bricks hang below the corner where the title and the HUD sit (tiles.area.y −0.5): in a frame with no free corner the
 * plate covers the box's top-left, and a band from the top would have hidden its top-left bricks (on a near miss the very
 * last brick).
 * The box has no exits and turns no wall, and the leap is pushed along the axes, so the run takes no trigonometry: Node and
 * Chromium play the same run of a seed.
 * Measured (round four M2.3, the finder's engine): seeds 1-100 end CEILING DOWN on 95, 94 and 95 in the
 * 800 × 450, 450 × 450 and 450 × 800 worlds (median 20.23, 20.52 and 20.55 s) and BRICKS LEFT on the rest, at the song's end
 * (27.5 s); and Chromium plays the same run as Node on all 300.
 */
export const barJump = {
  v: 1,
  meta: { name: "Bar Jump", description: "On every bar the balls leap and smash the bricks above. Will the ceiling fall before the song ends?", family: "rhythm", author: "builtin" },
  arena: { shape: "box", size: 0.9, restitution: 0.8, gravity: { x: 0, y: 900 } },
  bodies: [
    { id: "red", radius: 12, color: 0, team: 0 },
    { id: "blue", radius: 12, color: 1, team: 1 },
    { id: "green", radius: 12, color: 2, team: 2 },
    { id: "gold", radius: 12, color: 3, team: 3 },
  ],
  tiles: { layout: "grid", rows: 6, cols: 8, hp: 1, hpStep: 0, style: "neon", pitchBy: "col", area: { x: -1, y: -0.5, w: 2, h: 0.42 } },
  // jumps: what the HUD counts down (the leap rule spends one a bar, twelve at most); song: the bars left, the last one ends the run
  vars: [
    { id: "jumps", start: 12 },
    { id: "song", start: 13 },
  ],
  spawners: [
    { body: "red", at: "bottom", count: 1, speed: 0 },
    { body: "blue", at: "bottom", count: 1, speed: 0 },
    { body: "green", at: "bottom", count: 1, speed: 0 },
    { body: "gold", at: "bottom", count: 1, speed: 0 },
  ],
  rules: [
    // the leap: every ball stops, then jumps up with a sideways drift of its own
    { when: "bar", maxFires: 12, do: [{ act: "var", id: "jumps", op: "add", value: -1 }, { act: "speed", target: "all", scale: 0 }, { act: "impulse", target: "all", dir: "up", amount: "900 + 200 * r" }, { act: "impulse", target: "all", dir: "left", amount: "(r - 0.5) * 360" }] },
    { when: "bar", do: [{ act: "var", id: "song", op: "add", value: -1 }, { act: "sound", voice: "merge", pitch: 0 }] },
    { when: "beat", do: [{ act: "sound", voice: "hit", pitch: 7 }] },
    { when: "tileBroken", do: [{ act: "fx", kind: "burst" }] },
  ],
  finish: { any: [{ when: "tilesCleared", say: "CEILING DOWN" }, { when: "count", what: "song", atMost: 0, say: "BRICKS LEFT: {tiles}" }], winner: "none", timeoutSec: 45, timeoutSay: "BRICKS LEFT: {tiles}" },
  hud: [
    { show: "tiles", label: "bricks" },
    { show: "jumps", label: "jumps left" },
  ],
  look: { teamNames: ["RED", "BLUE", "GREEN", "GOLD", "PURPLE", "CYAN"], rim: 4, trail: true },
  sound: { scale: "pentatonic", root: 0, bpm: 120, voices: { wallHit: "none", ballHit: "none", tileHit: "hit", tileBroken: "gap" } },
  params: [
    { id: "rows", label: "rows", at: "tiles.rows", min: 2, max: 6, step: 1 },
    { id: "bpm", label: "tempo", at: "sound.bpm", min: 110, max: 150, step: 5 },
  ],
} as const;
