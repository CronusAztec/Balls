/*
 * --- blueprint-catalog-m3 --- Catalog: Last One In (battle). Twelve balls in four colours, three of each, bounce in a ring that
 * turns with one gap in it. A ball that slips out through the gap is out (a flash, and a shake when the studio's Screen Shake
 * is on: the shake action only notes an impact, and the camera shakes for it only when Screen Shake is above its default of
 * 0), and the last colour with a ball still inside wins. The first game where leaving loses. Everything speeds up with the clock, and more with every ball
 * gone, so the final colours cannot circle for ever. Heard: the wall bounces (a note each) and the balls going out (a gap
 * note); the balls' clashes are not.
 * Measured where a visitor plays it, in Chromium with the finder's engine (seeds 1-300): in the 800 × 450 world 297 runs end
 * by 27 s and 299 by 30 s (median 18.7 s, the longest 32.3 s); at 450 × 450, 293 and 299; at 450 × 800, 290 and 298. Two
 * colours are left for 4.1 to 4.8 s at the median, the last two balls for 2.7 to 3.2 s (more than 7 s on 28 to 39 of the
 * 300), and each colour wins 18 to 28 % of the runs. Node plays different runs of it on 35 to 41 of seeds 1-100 in each of
 * those worlds, so a number measured in Node alone (the fingerprint, bp-check, a gallery seed) is not what the page plays.
 * The sliders keep every run a clip: a gap of 24° to 45° and two to four balls a colour end by 27 s on 78 to 100 of 100
 * Chromium seeds at each corner, and under 8 s on at most 7 (the draft's narrowest gap, 15°, ended by 27 s on 5 to 9 of 100
 * at three and four balls a colour; one ball a colour at 60° ended under 8 s on 65).
 */
export const lastIn = {
  v: 1,
  meta: { name: "Last One In", description: "One gap in a turning ring. Slip through it and you are out. The last colour inside wins.", family: "battle", author: "builtin" },
  arena: { shape: "circle", size: 0.9, spinDegPerSec: 40, exits: [{ atDeg: 180, widthDeg: 30 }] },
  bodies: [
    { id: "red", radius: 12, color: 0, team: 0 },
    { id: "blue", radius: 12, color: 1, team: 1 },
    { id: "green", radius: 12, color: 2, team: 2 },
    { id: "gold", radius: 12, color: 3, team: 3 },
  ],
  vars: [{ id: "per", start: 3 }],
  spawners: [
    { body: "red", at: "random", count: "per", speed: 200 },
    { body: "blue", at: "random", count: "per", speed: 200 },
    { body: "green", at: "random", count: "per", speed: 200 },
    { body: "gold", at: "random", count: "per", speed: 200 },
  ],
  rules: [
    { when: "escape", do: [{ act: "fx", kind: "flash" }, { act: "fx", kind: "shake" }] },
    // the pace: 6 % faster every second of the clock, and 4 % more for every ball gone
    { when: "timer", sec: 0.25, do: [{ act: "speed", target: "all", scale: "(200 * 1.06 ^ t) * 1.04 ^ (4 * per - balls) / max(speed, 1)" }] },
  ],
  // (a run that reaches the timeout is the colour with the most balls inside: it leads, as in Colour Conquest)
  finish: { any: [{ when: "teamsLeft", atMost: 1, say: "{winner} STAYS IN" }], winner: "mostBalls", timeoutSec: 60, timeoutSay: "{winner} LEADS" },
  hud: [{ show: "balls", label: "still in" }, { show: "teams", label: "colours" }],
  look: { teamNames: ["RED", "BLUE", "GREEN", "GOLD", "PURPLE", "CYAN"], rim: 5, trail: true },
  sound: { scale: "pentatonic", root: 4, voices: { ballHit: "none" } },
  params: [
    { id: "per", label: "balls per colour", at: "vars[0].start", min: 2, max: 4, step: 1 },
    { id: "gap", label: "gap width", at: "arena.exits[0].widthDeg", min: 24, max: 45, step: 1 },
  ],
} as const;
