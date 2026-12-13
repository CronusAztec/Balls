/*
 * --- blueprint-catalog-m3 --- Catalog: Last One In (battle). Twelve balls in four colours, three of each, bounce in a ring that
 * turns with one gap in it. A ball that slips out through the gap is out (a flash, and a shake when the studio's Screen Shake
 * is on: the shake action only notes an impact, and the camera shakes for it only when Screen Shake is above its default of
 * 0), and the last colour with a ball still inside wins. The first game where leaving loses. Everything speeds up with the clock, and more with every ball
 * gone, so the final colours cannot circle for ever. Heard: the wall bounces (a note each) and the balls going out (a gap
 * note); the balls' clashes are not.
 * --- lab-lastin-spawn --- (round four M2.1, M3-F1; owner D13) The balls start apart, aimed at the centre: the spawners place
 * them at `scatter` (random spots kept 4 px clear of every ball already placed, in 16 draws at most) with `dir: "in"`. At
 * 1.19.0's `random` spots with random headings two balls touched at the start on 243 of 300 seeds and the first ball was
 * out within 1 s on 110; now no two touch on any seed (the closest pair 4.01 px apart) and the first ball is out within 1 s
 * on 7 (median 1.52 s).
 * Measured where a visitor plays it, in Chromium with the finder's engine (seeds 1-300): in the 800 × 450 world 292 runs end
 * by 27 s and 298 by 30 s (median 18.6 s, the longest 32.5 s); at 450 × 450, 291 and 297; at 450 × 800, 289 and 299 (at
 * `random`: 297, 293 and 290 by 27 s); none under 8 s. The banner comes 2.4 to 2.8 s after only two colours are left, at the
 * median, and 1.9 to 2.0 s after only two balls are (more than 7 s on 9 to 16 of the 300; at `random`, 17 to 20), and each
 * colour wins 20 to 29 % of the runs. Node plays different runs of it on 35 to 47 of seeds 1-100 in each of those worlds, so
 * a number measured in Node alone (the fingerprint, bp-check, a gallery seed) is not what the page plays.
 * The sliders keep every run a clip: a gap of 24° to 45° and two to four balls a colour end by 27 s on 77 to 100 of 100
 * Chromium seeds at each corner, and under 8 s on at most 7 (at 1.19.0's `random` start the draft's narrowest gap, 15°, ended
 * by 27 s on 5 to 9 of 100 at three and four balls a colour; one ball a colour at 60° ended under 8 s on 65).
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
    { body: "red", at: "scatter", count: "per", speed: 200, dir: "in" },
    { body: "blue", at: "scatter", count: "per", speed: 200, dir: "in" },
    { body: "green", at: "scatter", count: "per", speed: 200, dir: "in" },
    { body: "gold", at: "scatter", count: "per", speed: 200, dir: "in" },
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
