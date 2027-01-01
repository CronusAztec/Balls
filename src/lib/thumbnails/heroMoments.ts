import { MODE_IDS, type ModeId } from "@/lib/physics/types";
import type { HeroCamera } from "./heroFrame";

/*
 * --- mode-thumbnails --- The hero moment of every mode: the instant its card picture (public/modes/<mode>.webp) shows –
 * mid-action with the payoff on screen – as the settings of a link, a pinned seed, a second of the run and a camera
 * (--- plate-redesign --- all in the house look, HERO_LOOK_QUERY). scripts/generate-mode-previews.mjs renders each one through the page's still
 * camera (window.__jumpingBallsStill: the fast export's deterministic canvas, so the same entry gives the same picture on any
 * machine) and frames it the same way for every card (lib/thumbnails/heroFrame.ts). A mode without an entry fails the
 * generator and the tests (`missingHeroModes()`): a new mode adds its line here.
 *
 * The viral bot's covers use the same idea for a clip (`heroMomentSec()`): the payoff on screen, not the first frame.
 */

export interface HeroMoment {
  /** One line: what the picture shows. */
  moment: string;
  /**
   * The link's settings (the URL keys of lib/settings.ts and the modes' own), on top of HERO_BASE_QUERY; no mode=, no seed=.
   * --- card-pictures --- (round two A11) The picture's settings are its card's (`card`, else these) plus its dressing
   * (HERO_DRESSING_KEYS: the HUD it turns off) and nothing else, so the picture shows the run the card opens
   * (tests/modeThumbnails.test.ts); the generator renders `pictureQuery()`, the card's link with this dressing on.
   */
  query: string;
  /** The physics seed, pinned like a link's `seed=`. */
  seed: number;
  /** The second of the run pictured (simulation time). */
  atSec: number;
  /** The subject square (default: the centred square of the world – what a clip records). */
  camera?: HeroCamera;
  /** A colour of the mode ("#rrggbb") for the frame's edge glow, which the house look leaves off (heroFrame.ts: THUMB_EDGE_GLOW). */
  tint: string;
  /**
   * --- card-looks --- The settings the mode card's link carries instead of `query` (on top of HERO_BASE_QUERY, like it): the
   * picture's look on top of the page's start pace, where the picture's own settings end no run inside the default clip or the
   * start look plays better (measured: the line's comment), and (--- card-words --- round two A5) the picture's settings without
   * its HUD-off keys where the picture leaves out the words the first visit shows: every card keeps them (tests/studioLooks.test.ts).
   * A paced mode's card names its pace, since a key it leaves out reads the link base. Absent: the card links to `query`.
   */
  card?: string;
  /**
   * --- card-looks --- false: the card's link leaves the picture's seed out (that run does not end inside the clip, holds included;
   * --- battle-in-clip --- round three M1.2: Square Battle Royale's does since, and its card keeps the fresh battle a visit).
   */
  cardSeed?: false;
}

// --- plate-redesign ---
/**
 * The house look as a link writes it: the whole patch of the Plate theme (lib/themes.ts), its id and its colours, no hue circle.
 * Written out here because the landing page's modules read this file and must not pull in the settings; tests/modeThumbnails.test.ts
 * holds it to `applyTheme(…, "plate")` in all fifty modes.
 */
export const HERO_LOOK_QUERY = "rwalls=0&cc=%23e9e7e0&bc=%23ff5a36&bc2=%236b93ff&lc=%23e9e7e0&theme=plate&bgt=solid&bg1=%230b0b0d&bg2=%230b0b0d&trc=%23ff5a36%2C%23ff5a36";
// --- end plate-redesign ---

/**
 * What every hero moment shares: ball and wall glow and the trails on, and (--- plate-redesign ---) the house look, so a card shows
 * and opens its best moment in Plate (first in the link, so an entry leaves these keys alone). The house look draws no glow: the
 * two switches are for the visitor who picks another look on the page a card opened.
 */
export const HERO_BASE_QUERY = `glow=1&trails=1&wglow=1&${HERO_LOOK_QUERY}&hk=1`;

export const HERO_MOMENTS: Record<ModeId, HeroMoment> = {
  classic: { moment: "the ring field about to break: the inner ring flashing at the hit, the ones round it still closed", query: "gap=1&s=500&shake=0.3&wbreak=all&resn=1&r=11" /* --- card-pictures --- (round two A11: the card's run, the start look's pace: the inner ring bursting at 2.8 s with five still closed; seed 1 out at 16.9 s in the page) */, seed: 1, atSec: 2.8, tint: "#c04dff", card: "gap=1&s=500&shake=0.3&wbreak=all&resn=1&r=11" /* --- card-looks --- (the start look's pace, clip-start: the picture's own settings end no run of 8 by 45 s; this one 7 of 8 by 27 s, seed 1 out at 18.1 s) */ },
  accumulation: { moment: "grey frozen balls ringing the spiked arena, the live ball racing its last 0.2 s", query: "s=500&wt=4&gap=0.35&at=3&spikes=1&aim=1" /* --- card-pictures --- (round two A11: the card's run, the aimed launch at speed 500: the second 0.2 s, with 11 frozen balls; the run goes on past 18.5 s) */, seed: 5, atSec: 16.5, tint: "#ff4fd8", card: "s=500&wt=4&gap=0.35&at=3&spikes=1&aim=1" /* --- card-looks --- (the start look's pace with the spikes: 8 of 8 by 27 s, the picture's 3 of 8; seed 5 out at 16.4 s; --- aimed-launch --- round two A10a: the start look's aimed launch at speed 500, 7 of 8 by 27 s, seed 5 out at 18.95 s after 14 frozen balls) */ },
  multiply: { moment: "the race near its limit: the ring packed with over 180 balls, one more on its way out", query: "mrace=1" /* --- review fix (B5) --- (the studio's start look, the race to 200: seed 2 full at 21.3 s, over at 22.8 s; the old picture's link ended on no seed and buzzed at 200 balls) */, seed: 2, atSec: 18.6, camera: { x: 0.485 }, tint: "#ffd23f" },
  lines: { moment: "the string art nearly finished: bone strings from bounce to bounce, the newest one bright, the ball off the key it struck", query: "s=700&lns=64" /* --- string-art --- (the start look: finished at 21.6–24.7 s) */, seed: 1, atSec: 20.5, tint: "#4dd2ff" },
  paint: { moment: "the circle nearly covered in three coats: vermilion, cobalt and the first strokes of amber, the ball white on top", query: "r=12&s=600&pgu=1" /* --- paint-full --- (the start look: full at 16.9–25.0 s) */, seed: 1, atSec: 18.4, tint: "#ff7a3d" },
  target: { moment: "the countdown at 4: a correct hit bursting a numbered segment of the ring, the next one lit", query: "r=11&wt=5&tt=1.6&tc=7&s=700" /* --- clip-pacing --- (as picked: ten numbers at speed 400, --- pace-as-look --- the link base's) */ /* --- card-pictures --- (round two A11: the card's seven numbers at speed 700: the hit on 5 bursting its segment as the countdown turns 4; done at 13.3 s) */, seed: 6, atSec: 7.05, tint: "#ff4d6d", card: "r=11&wt=5&tt=1.6&tc=7&s=700" /* --- card-looks --- (the start look's seven numbers at speed 700, written out (--- pace-as-look ---): 8 of 8 by 27 s, the picture's 0 of 8; seed 6 done at 13.3 s) */ },
  portal: { moment: "a teleport: the ball bursting out of a portal, the jump drawn in its pair's colour, the other pairs round the ring", query: "s=600&tt=1.6&ptc=5" /* --- portal-options --- (D3 review: the start look; round three M3.1: five pairs of four jumps at ball speed 600, written in the order settingsToSearchParams writes) */ /* --- card-pictures --- (round two A11: the card's run on the page's ball and wall: the tenth teleport out of the gold twin, the ring washed gold; round three M3.1: that jump at 12.35 s on seed 1's run at speed 600, out at 21.47 s; at speed 400 with three jumps a pair it came at 11.97 s, out at 16.0 s) */, seed: 1, atSec: 12.5, tint: "#7c5cff", card: "s=600&tt=1.6&ptc=5" /* --- card-looks --- (round two A5: the start look's pairs on the page's ball and wall, its run; round three M3.1: at speed 600 with four jumps a pair, 12 of 12 out by 27 s, seeds 1–12 in both worlds, at 12.6–21.6 s – three jumps a pair at speed 400: 10 of 12; seed 1 out at 21.47 s) */ },
  shatter: { moment: "rings of segments from amber to bone, the ball smashing out through them", query: "r=11&wc=6&shs=36&shh=2&shb=1" /* --- review fix B3 --- (the page's pace, six rings of even bricks, written out (--- pace-as-look ---): the ball bursts through the last ring at 11.8 s, every ring cracked and lit) */, seed: 3, atSec: 11.8, tint: "#5ce1e6" },
  colorMatch: { moment: "a colour match early in the run: the struck segment breaking off the ring, the other colours still in place", query: "r=11&wt=5&tt=1.6&cms=8&cmc=3&s=700" /* --- clip-pacing --- (as picked: twelve segments in seven colours at speed 400, --- pace-as-look --- the link base's) */ /* --- card-pictures --- (round two A11: the card's eight segments in three colours: a green match shattering its segment at 3 left; out at 13.6 s) */, seed: 1, atSec: 1.2, tint: "#ffb703", card: "r=11&wt=5&tt=1.6&cms=8&cmc=3&s=700" /* --- card-looks --- (the start look's eight segments in three colours, written out (--- pace-as-look ---): 7 of 8 by 27 s, the picture's 0 of 8; seed 1 out at 13.6 s) */ },
  grow: { moment: "the ball a bounce from filling its ring, the rim bright from the last hits", query: "gLaw=multiply&gFill=finish&gStep=3&gStart=20&gHue=1&gMark=1&gPitch=1" /* --- review fix (B5) --- (the studio's start look: seed 1 full at 20.2 s; the old picture's link never filled) */ /* --- card-pictures --- (round two A11: the card's fill from 20 % at 3 %: 88 % and amber at 20.4 s, full at 20.6 s) */, seed: 1, atSec: 20.4, tint: "#ff5a36", card: "gLaw=multiply&gFill=finish&gStep=3&gStart=20&gHue=1&gMark=1&gPitch=1" /* --- weak-start-looks --- (round two A8a: the start look since, from 20 % at 3 %: seed 1 full at 20.6 s) */ },
  drop: { moment: "balls from vermilion to pale amber raining through the pegs, the pads they hit lit", query: "dbc=16&dsi=0.2&dsv=0.7", seed: 1, atSec: 4, tint: "#4cc9f0" },
  box: { moment: "fat squares mid-polyrhythm, each with its own count left", query: "s=575&r=11&bxn=4&bxa=1&bxgr=3&bxr=4:5:6" /* --- box-finale --- (Lane E, E4: the start look's pace and shape size) */, seed: 1, atSec: 11.3, tint: "#f72585" /* --- card-looks --- --- box-finale --- (the picture's square box and fat squares at the start look's pace and size, the last two ending on corners: 0 by 27 s on 8 of 8 in both worlds, 17.7–22.9 s; seed 1 at 22.5 s. The tall box with the finale ran 22.0–30.8 s, seed 1 at 29.9 s) */ },
  pendulum: { moment: "the pendulum wave in its first S: every bob a little behind the next, their arcs fading behind them", query: "pwn=20&pwk=20&pwt=24&pwtr=0.5" /* --- card-pictures --- (round two A11: the card's 24 s cycle: the fan at 0.6 s, its old picture's at 1 s of the 40 s cycle) */, seed: 1, atSec: 1.2, camera: { x: 0.44, y: 0.34, zoom: 1.2 }, tint: "#9d4edd", card: "pwn=20&pwk=20&pwt=24&pwtr=0.5" /* --- card-looks --- (the start look's 24 s cycle, written out (--- pace-as-look ---): IN LINE! at 24.0 s, the picture's at 40.0 s) */ },
  polyrhythm: { moment: "sixteen voices fanned out along their chords in a wave from vermilion to bone", query: "prl=arcs&prcs=24" /* --- clip-pacing --- (as picked: the 30 s cycle, --- pace-as-look --- the link base's) */ /* --- card-pictures --- (round two A11: the card's 24 s cycle: the wave at 2.4 s, the old picture's at 3 s of 30 s) */, seed: 1, atSec: 2.4, tint: "#3ddc97", card: "prl=arcs&prcs=24" /* --- card-looks --- (the start look's 24 s cycle, written out (--- pace-as-look ---): IN PHASE! at 24.0 s, the picture's at the 30 s clip's last frame) */ },
  collide: { moment: "the jar pouring out: a stream of orbs falling through the opening onto the heap below it, the small ones first, the biggest still inside, the count of the orbs left in the jar", query: "cpsy=1&cpsq=1&cpac=10&cppo=14&cppl=1" /* --- collide-pour --- (the start look: empty at 18.8–19.9 s on every seed; D2 review: the stream and the heap seen) */, seed: 1, atSec: 17.3, tint: "#80ffdb" },
  glass: { moment: "a full glass smash: the pane under the ball shattering, shards in the air", query: "g=500&gll=1" /* --- glass-real --- (Lane E, E4: the start look's leading camera and gravity: HOME at 24.6 s, the card's run inside its clip; seeds 1–8 at 22.2–25.5 s) */, seed: 1, atSec: 8.4 /* (the shatter with the next panes in view, no stage label) */, camera: { zoom: 1.45 }, tint: "#b8c0ff" },
  multipliers: { moment: "a swarm of clones pouring through the gates, the tray under them filling up", query: "mpsb=3&mprw=10", seed: 1, atSec: 7, camera: { x: 0.5, y: 0.54, zoom: 1.205 }, tint: "#ffd60a" },
  doublePendulum: { moment: "three double pendulums flung apart over the harp strings, their trails behind", query: "dpn=3&dprs=0&dpa1=150&dpa2=120&dptr=2.5" /* --- dp-three-start --- (round four M1.3, D5: the start look's three pendulums and 2.5 s trails on the card and the picture – seed 1 apart by 2.8 s, the last bobs 1.6 arm lengths apart at 8.6 s, over at 30.0 s; the lead re-renders public/modes/doublePendulum.webp) */, seed: 1, atSec: 8.6, tint: "#ff006e" },
  illusion: { moment: "the trick revealed: the eight balls on their straight lines riding the rolling circle", query: "ilsg=1&ilc=4" /* --- illusion-stage --- (the start look: revealed at 12 s, over at 16.0 s on every seed; the white spaces' heart is the Hidden Heart card's) */, seed: 1, atSec: 13.2, camera: { zoom: 1.1 }, tint: "#22d3ee" },
  stringBattle: { moment: "String Circle: three balls with their strings fanned to the rim, each with its count of strings", query: "sbv=1&sbd=25&sbst=circle&sbb=0&sbh=0" /* --- card-pictures --- (round two A11: the card's run, its Clip Limit and steady verdict with the HUD off: the same battle to 25 s, the strings at 14 s as before) (--- string-battle-first-look --- round four M1.1: the card's sbb=0; the circle style draws no badge, so the picture stays) */, seed: 1, atSec: 14, camera: { x: 0.5, y: 0.56, zoom: 1.2 }, tint: "#00f5d4", card: "sbv=1&sbd=25&sbst=circle&sbb=0" /* --- card-looks --- (the circle with the mode's own Clip Limit: judged at 25.0 s on every seed, its hold inside the clip; the circle alone ran 31–43 s, 0 of 8 by 30 s) (--- card-words --- round two A5: with the first visit's title and counter, the picture's sbh=0 left out: the same run) (--- steady-verdict --- round two A10b gave the card the steady verdict; A-g7 review: taken off again, for its banner and strip then showed the share averaged over the last seconds while the rim arcs show the final rim – seed 1 TR WINS 41 % against arcs at 60 %; round two Z1c: back on, the banner and strip reading the frozen rim the arcs show – seed 1 TR WINS 60 % –, the crown changing in the clip's last 0.5 s on 40 of 200 runs against 99 without it, and on none of seeds 1–12) (--- string-battle-first-look --- round four M1.1, D4: sbb=0, the start look's badge off, which a card keeps) */ },
  powerLayers: { moment: "a hit on the top of the stack, a hundred layers a band from amber to bone", query: "pll=400&plb=none&plp=0", seed: 1, atSec: 4.6, camera: { x: 0.5, y: 0.5, zoom: 1.08 }, tint: "#ff5400", card: "pll=400" /* --- card-words --- (round two A5: the picture's 400 layers with the first visit's rule pills and sound badge, which the picture leaves out: the same run, 10.8 s on every seed) */ },
  race: { moment: "the whole field in one pack among the first pegs, the leader breaking away", query: "rcl=6&rcst=0&rcmm=0" /* --- finales-in-clip --- (B6: the picture's 8-screen track, --- pace-as-look --- the link base's) */ /* --- card-pictures --- (round two A11: the card's eight racers on the 6-screen track: Gold crowned among the pegs and ramps at 4.4 s; over at 19.6 s) */, seed: 1, atSec: 3.1, camera: { y: 0.65, zoom: 1.5 }, tint: "#ef233c", card: "rcl=6&rcst=0&rcmm=0" /* --- card-looks --- (the page's eight racers: a median 29.6 s, ten racers 29.9 s; seed 1 finishes at 27.1 s, with ten 30.9 s; --- finales-in-clip --- the start look's 6-screen track, written out (--- pace-as-look ---): seed 1 over at 19.6 s, the podium from 16.1 s) */ },
  battle: { moment: "twelve numbered squares clashing, three KO bursts on screen", query: "s=700&btn=12" /* --- battle-in-clip --- (round three M1.2: the start look's twelve squares at ball speed 700 – three KO blasts on screen, the squares of 4.45, 4.68 and 4.75 s, with eight left; seed 1's winner stands at 17.6 s) */, seed: 1, atSec: 4.8, tint: "#ff4d4d", cardSeed: false /* --- card-looks --- (seed 1's winner at 29.1 s leaves no room for the 3 s hold: the card leaves the seed out) (--- battle-in-clip --- round three M1.2: the card still plays a fresh battle each visit – 966 of 1,000 seeds are over by 27 s at the start look's pace) */ },
  ctf: { moment: "a flag carried home: the burst at the base, the other team on its way back", query: "ctfn=3&s=600", seed: 2, atSec: 11, camera: { y: 0.58, zoom: 1.1 }, tint: "#3a86ff" /* --- ctf-flag-run --- (Lane E, E6: the start look, three a side at 600; seed 2 swings 0:1, 1:1, 1:2, 2:2 and wins 3:2 at 23.0 s in every world, the picture at its third capture. Three a side at 400 ran 27 s, the card opened two a side) */ },
  runner: { moment: "the runner in the air over the barrier, on the beat", query: "rrn=18&rrd=1" /* --- card-pictures --- (round two A11: the card's 18 obstacles: the same jump over the twin spikes at 3.6 s; LEVEL COMPLETE at 20.6 s) */, seed: 1, atSec: 3.6, camera: { x: 0.43, y: 0.48, zoom: 1.8 }, tint: "#06d6a0", card: "rrn=18&rrd=1" /* --- card-looks --- (the page's 24 obstacles at the picture's density: LEVEL COMPLETE by 27 s on 6 of 6, the page's own 0 of 6 and the picture's 40 obstacles 38–40 s; seed 1 at 25.1 s; --- finales-in-clip --- the start look's 18 obstacles, written out (--- pace-as-look ---): seed 1 at 20.6 s) */ },
  paddle: { moment: "a catch on the platform, every flight so far drawn faintly behind the ball", query: "pdsk=0.85&pdsp=1&pdg=20" /* --- pace-as-look --- (the start look's goal of 20, written out) */ /* --- card-pictures --- (round two A11: the card's skill of 0.85: the 10th catch on the white platform, the comet's trail and sparks; over at 27.9 s. Z-g3 review: framed higher and wider so the whole "10" shows, both walls too, left of the wall's info button, which covers the picture's top-right corner) */, seed: 1, atSec: 8.5, camera: { x: 0.5, y: 0.58, zoom: 1.25 }, tint: "#ffbe0b", card: "pdsk=0.85&pdsp=1&pdg=20" /* --- card-looks --- (the page's paddle skill: GAME OVER by 27 s on 4 of 8, the page's own 2 of 8 and the picture's perfect paddle never; seed 1 at 24.7 s; --- finales-in-clip --- with the start look's goal of 20, written out (--- pace-as-look ---), a run ends on a win or a GAME OVER: seed 1 out at 15 catches, over at 24.7 s; --- paced-start-looks --- round two A9: the start look's skill of 0.85, written out – 39 wins of 40, seeds 1–40 in both worlds, every run over at 24.1–28.5 s; seed 1 wins after two misses, over at 27.9 s) */ },
  vortex: { moment: "a full funnel: two rings of balls circling down toward the hole", query: "vxrl=rings" /* --- finales-in-clip --- (B6: the picture's stagger release, --- pace-as-look --- the link base's) */ /* --- card-pictures --- (round two A11: the card's ring release: two rings of balls on their way down at 14 s; PEW! at 22.5 s) */, seed: 1, atSec: 14, camera: { zoom: 1.1 }, tint: "#00bbf9", card: "vxrl=rings" /* --- finales-in-clip --- (the start look's ring release, written out (--- pace-as-look ---): 22.5 s on every seed; the stagger ran 29–31 s, seed 1 30.9 s, and the card left the seed out) */ },
  journey: { moment: "the ball past the first ring of a rings stage, the field still closed around it", query: "js=rings-l,glass,pegs,home", seed: 1, atSec: 2, camera: { x: 0.5, y: 0.53, zoom: 1.4 } /* --- low-findings --- (the stage label framed out) */, tint: "#ff5a36" },
  bullseye: { moment: "the bull on the last shot: the ball in the middle of the board, the burst and its points above it", query: "bys=10&byi=1.4&byp=-1" /* --- pace-as-look --- (the start look's ten shots, written out) */ /* --- card-pictures --- (round two A11: the card's ten shots, one every 1.4 s, the last steered into the bull: BULLSEYE! at 16.25-17.25 s; over at 18.6 s) */, seed: 1, atSec: 16.7, camera: { x: 0.5, y: 0.63, zoom: 1.45 } /* --- low-findings --- (the corner counters framed out) */, tint: "#ef476f", card: "bys=10&byi=1.4&byp=-1" /* --- card-looks --- (round two A5: the start look's ten shots and its last one steered into the bull, written out (--- pace-as-look ---), with the picture's Gerald: BULLSEYE! on the last shot at 20.9–24.0 s and the run over at 24.0–26.5 s, seeds 1–12 in both worlds; seed 1 at 26.1 s. The picture's shot every 0.4 s and its bull on shot 2 ended the run at 8.1–10.9 s. --- paced-start-looks --- round two A9: and the start look's shot every 1.4 s, written out – BULLSEYE! on the last shot at 13.7–16.8 s and the run over at 16.9–19.3 s; seed 1 at 18.6 s) */ },
  mergeRing: { moment: "a full pile of big tiers, the next small one dropping in from the neck", query: "mri=0.4&mrs=3&mrg=3" /* --- clip-pacing --- (as picked: seven tiers, a ball every 0.4 s, three spawn tiers – --- merge-ring-staged --- the start look's pace, written out (--- pace-as-look ---) – and gravity 1, the link base's; the start look's is 3) */ /* --- card-pictures --- (round two A11: the card's gravity 3: two stars merging in a halo over the hexagon at 16 s; a verdict at 20.5 s) */, seed: 1, atSec: 16, tint: "#f472b6", card: "mri=0.4&mrs=3&mrg=3" /* --- card-looks --- (the start look's pace with its gravity 3, written out (--- pace-as-look ---): a verdict by 27 s on 8 of 8, gravity 1 on 5 of 8; seed 1 at 20.5 s) */ }, // --- merge-ring ---
  spiralGlass: { moment: "the outer band bored open, a ring of balls circling the glass core, shards flying off its face", query: "sgv=1.2&sgh=1" /* --- clip-pacing --- (as picked: glass of two hits, --- pace-as-look --- the link base's) */ /* --- card-pictures --- (round two A11: the card's glass of one hit: the bands bored open, six balls round the core at 13 s; GLASS CLEARED at 17.8 s in the page, 30 s was past it) */, seed: 1, atSec: 13, tint: "#e879f9", card: "sgv=1.2&sgh=1" /* --- card-looks --- (the start look's glass of one hit, written out (--- pace-as-look ---): GLASS CLEARED at 19.3–19.9 s, two hits 26–27 s, past the banner's room; seed 1 at 19.8 s) */ }, // --- spiral-glass ---
  songRing: { moment: "five of seven note tiles lit round the ring, the ball off the fifth, the playhead sweeping on", query: "" /* --- card-pictures --- (round two A11: the run as it plays now: the fifth tile lit at 7.5 s, no longer at 8.87 s) */, seed: 1, atSec: 7.5, tint: "#a78bfa" }, // --- song-ring ---
  sandPlate: { moment: "the sixth note's figure drawn in sand, the last loose grains streaming onto its lines, the dots climbing under the plate", query: "", seed: 1, atSec: 11.2, tint: "#34d399" }, // --- sand-plate --- (--- review fix (C3) --- 1.2 s into the sixth note of 2 s)
  blueprint: { moment: "Ring Breaker: the swarm filling the rings it has broken, the outer ones still closed", query: "blp=ringBreaker", seed: 1, atSec: 11.4, tint: "#22d3ee" }, // --- blueprint --- (Mode Lab's card: a catalog game with every ball on screen; --- review fix (blueprint) --- the rings sit inside a solid rim and seed 1 ends at 12.0 s: 11.4 s, before the end's sweep)
  beatDrop: { moment: "the ball landing on the drum on the beat, the coloured beat lines behind it", query: "bdd=1&bda=1", seed: 1, atSec: 8, camera: { x: 0.42, y: 0.62, zoom: 1.8 }, tint: "#b5179e" },
  territory: { moment: "the territory map half painted, borders jagged, a blast and a whirl biting into the other side" /* --- territory-swing --- */, query: "tyr=4&tye=2&tyb=3&tybg=0" /* --- pace-as-look --- (the start look's swing, written out) */, seed: 1, atSec: 14.5, camera: { x: 0.5, y: 0.545, zoom: 1.1 } /* --- low-findings --- (PICK A SIDE and the clock framed out, the score bar kept) */, tint: "#4895ef" },
  maze: { moment: "four racers mid-maze, every racer's trail in its own colour mapping the way it came", query: "mzn=4&mzto=1&mzbg=0&mzhud=0&mzfo=1&mzd=25" /* --- maze-own-trails --- (round four M1.2, D12: the start look's own-colour trails, mzto=1, on the picture and the card; the lead re-renders public/modes/maze.webp) */ /* --- finales-in-clip --- (review fix: the picture's 12 columns, --- pace-as-look --- the link base's (the start look's are 14: the picker's card carries them, lib/studioLooks.ts cardLinkPatch), and the start look's first ball out within 25 s, written out) */, seed: 6, atSec: 7.2, camera: { x: 0.4, y: 0.45, zoom: 1.6 }, tint: "#38b000", card: "mzn=4&mzto=1&mzbg=0&mzfo=1&mzd=25" /* --- card-words --- (round two A5: the picture's run with the first visit's HUD, the picture's mzhud=0 left out: the same run, seed 6 out at 10.25 s) */ },
  conveyor: { moment: "balls bouncing in the rings, two on their way out through the gaps, the next one on the belt", query: "cvi=2", seed: 1, atSec: 9, camera: { zoom: 1.05 }, tint: "#f4a261" /* --- conveyor-count --- (Lane E, E6: the start look, a ball every 2 s, and the whole square: the belt and the big counter share its top, so no crop shows the one without cutting the other; the counter's word makes it a card with words, MODE_CARD_WORDS) */ },
  orbGrid: { moment: "the orbs' wave at its peak", query: "ogC=44&ogR=43&ogD=corner&ogS=0.8&ogB=0.882&ogRhythm=corner&ogCycle=26&ogHud=0" /* --- finales-in-clip --- (B6: the picture's 30 s cycle, --- pace-as-look --- the link base's) */ /* --- card-pictures --- (round two A11: the card's 26 s cycle with the HUD off: the peak at 12.5 s, the old picture's at 14.5 s of 30 s) */, seed: 3, atSec: 12.5, camera: { x: 0.506, y: 0.567, zoom: 1.25 }, tint: "#4cc9f0", card: "ogC=44&ogR=43&ogD=corner&ogS=0.8&ogB=0.882&ogRhythm=corner&ogCycle=26" /* --- finales-in-clip --- (the start look's 26 s cycle, written out (--- pace-as-look ---): IN PHASE at 26.0 s and its card and chord inside the clip; at 30 s the landing was the clip's last frame) (--- card-words --- round two A5: with the first visit's HUD, the picture's ogHud=0 left out) */ },
  fightLeague: { moment: "Thor's hammer, grown to its full size, taking 23 points off Loki: both have 24 left", query: "r=12&flSnd=struck&flRu=heavy&flOd=0&flHp=140" /* --- heavy-rules --- (the start look's fight: seed 18, Loki ahead from the first blow, the two level at 24 here, Thor the winner with 3 left) */, seed: 18, atSec: 12.3, camera: { x: 0.45, y: 0.33, zoom: 1.5 } /* --- card-pictures --- (1.24.1: the health bar at its full height with its left end, and the arena's left wall; at 1.7 the edge cut them. The bar's right end is out of the frame) */, tint: "#ffd166" },
  landClaim: { moment: "half the wall taken: the columns a mosaic of the four teams' colours", query: "teams=France*6b93ff*%F0%9F%87%AB%F0%9F%87%B7,Brazil*3fb68b*%F0%9F%87%A7%F0%9F%87%B7,Spain*ff5a36*%F0%9F%87%AA%F0%9F%87%B8,Colombia*ffb224*%F0%9F%87%A8%F0%9F%87%B4&lcm=claim&lch=0&tsb=0&tn=0&lcb=1" /* --- claim-in-clip --- (round four M3.2: one ball a country, the run of the card below; seed 3 in the page's world, 56 % of the wall claimed at 11.5 s – the old run's 60 % at 5 s –, over at 16.3 s) */, seed: 3, atSec: 11.5, camera: { x: 0.5, y: 0.587, zoom: 1.25 }, tint: "#2a9d8f", card: "teams=France*6b93ff*%F0%9F%87%AB%F0%9F%87%B7,Brazil*3fb68b*%F0%9F%87%A7%F0%9F%87%B7,Spain*ff5a36*%F0%9F%87%AA%F0%9F%87%B8,Colombia*ffb224*%F0%9F%87%A8%F0%9F%87%B4&lcm=claim&tsb=0&tn=0&lcb=1" /* --- card-words --- (round two A5: with the first visit's title and counter, the picture's lch=0 left out: the same run) (--- claim-in-clip --- round four M3.2: one ball a country. The claim of three a country was over at 7.0–9.6 s on every seed, under the Find slider's 10 s; more rows or blocks change nothing, since a ball joins every 8 blocks. One a country, seeds 1–100 in both worlds: over at 14.2–18.3 s, median 15.9 s, 102 of 200 within 0.5 s of 16 s; seed 3 ends at 16.3 s on Colombia by 85 blocks to Spain's 83, SUCH A CLOSE BATTLE) */ },
  // --- colour-sort ---
  colourSort: { moment: "the bullseye sorted: every colour in its own band, the rim lit by the last ball home", query: "csn=50&csw=55&csv=340&csr=8&dur=17&lh=0" /* --- colour-sort-payoff --- (round three M2.2: the start look's 200 wider balls; seed 1 in Chromium at 5.4 s, 197 of 200 sorted, the bullseye whole at 6.8 s and mixing again from 7.3 s – the old 9 s fell in the remix) */, seed: 1, atSec: 6.8 /* --- plate-redesign --- (the moment it is whole: at 5.4 s the flat look's small balls read as a dim card) */, camera: { zoom: 1.12 }, tint: "#5b8cff", card: "csn=50&csw=55&csv=340&csr=8&dur=17" /* --- card-words --- (round two A5: the first visit's title, subtitle and sorted counter, which the picture's lh=0 leaves out: the same run) (--- colour-sort-payoff --- round three M2.2: the start look, written out, so the card opens the run the page starts on) (--- loop-whole-cycles --- round four M1.4: and its clip of one whole cycle) */ },
  starChords: { moment: "the five stars just closed together: every chord drawn, the inner circles round the middle", query: "dur=16&lh=0", seed: 1, atSec: 12.3, tint: "#b9a8ff", card: "dur=16" /* --- card-words --- (round two A5: with the first visit's loop HUD, the picture's lh=0 left out: the same run) (--- loop-whole-cycles --- round four M1.4: the start look's clip, cut on the seam to one whole 15 s loop) */ }, // --- chord-stars ---
  // --- bead-hoops --- (the account's navy page)
  hoops: { moment: "all eight beads up at the top spin, lined up level across the face-on hoops (g/ω² under the centre)", query: "lh=1&hpw0=0.56&hpr=18&hprt=0&hpb=1" /* --- card-pictures --- (round two A11: the card's spin from 0.56 over 24 s: all eight beads up and level across the face-on hoops at 27.5 s; over at 30.0 s) --- hoops-payoff-end --- (round four M1.3: the start look's spin over 18 s and its 1 s hold – the link base's own hold, so no hph pair: a key that changes nothing is a no-op –: all eight up at 16.07 s, the top spin from 18 s, where the hoops face the camera and the beads sit level within a pixel, over at 19.0 s; the lead re-renders public/modes/hoops.webp) */, seed: 1, atSec: 18, camera: { zoom: 1.2 }, tint: "#f2c46a", card: "lh=1&hpw0=0.56&hpr=18&hprt=0&hpb=1" /* --- finales-in-clip --- (B6: the studio's start look – the title, the live counter and a spin from 0.5: the first bead up at 4 s, all eight by 19 s; --- weak-start-looks --- round two A8b: the start look since, from 0.56 over 24 s, a 6 s hold, no return and the bed – the first bead up at 1.4 s, all eight by 21.4 s and up to the run's end at 30.0 s; the picture stays for A11; --- hoops-payoff-end --- round four M1.3: over 18 s and held 1 s since, all eight by 16.1 s and the run over at 19.0 s) */ },
  ellipseFoci: { moment: "the volley mid-flight: an arc of comets bouncing off the rail toward the far focus, a faint fan of their paths behind them", query: "efT=3&efTr=0.45&efR=every&efPa=1&dur=12&lh=0" /* --- focus-shot-full-table --- (round three M2.2: the start look's 3 s transit, a volley every pass and the paths; seed 2 in Chromium at 1.65 s, the old 2.2 s's point of a 4 s transit: past it the arc closes on the far focus) */, seed: 2, atSec: 1.65, camera: { zoom: 1.12 }, tint: "#ff5a36", card: "efT=3&efTr=0.45&efR=every&efPa=1&dur=12" /* --- card-words --- (round two A5: with the first visit's loop HUD, the picture's lh=0 left out: the same run) (--- focus-shot-full-table --- round three M2.2: the start look, written out, so the card opens the run the page starts on) (--- loop-whole-cycles --- round four M1.4: and its clip of two whole passes) */ }, // --- ellipse-foci ---
  beatMachine: { moment: "the marble xylophone mid-tune: Ode to Joy's marbles falling from their tubes onto the five lettered keys, one bouncing off a struck key, others riding the lift", query: "bmSrc=tune&bmC=1&bmDh=20&lh=0" /* --- review fix (D1) --- (the picture of the start look's keys, without its HUD) */ /* --- card-pictures --- (round two A11: the card's counter on, under the picture's lh=0) */, seed: 1, atSec: 3.5, camera: { zoom: 1.15 }, tint: "#c08a3f", card: "bmSrc=tune&bmC=1&bmDh=20" /* --- review fix (D1) --- (the start look: Ode to Joy with the note counter, its chord and name at 18.0 s of a 20.4 s loop on every seed; the picture's seeded phrase has no chord and no end) */ }, // --- beat-machine ---
  waveTank: { moment: "the seven-gap grating: tall ridges just past the barrier, a few sharp beams fanning toward the bells, the bells they reach lit", query: "lh=0&wtR=56&wtT=42&wtG=2%4013%2C%201%408%2C%207%409&wtD=2.5" /* --- review fix (D1) --- (the start look's grating, 6 s into its climax) */, seed: 1, atSec: 22, camera: { y: 0.51, zoom: 1.28 }, tint: "#c8d6ff", card: "wtR=56&wtT=42&wtG=2%4013%2C%201%408%2C%207%409&wtD=2.5" /* --- review fix (D1) --- (the start look in the picture's ridges and tilt: the double slit's stripes from the first frame, the grating's beams and chords at 16–25 s of one 30 s loop; the picture's 1, 2, 7 opens on one gap) */ }, // --- wave-tank ---
  brickRebuild: { moment: "the emblem half smashed: 130 balls tearing up through the cobalt field, the amber ring and the bone square", query: "brB=6&brE=3&brV=600&brS=7&lh=0" /* --- brick-smash-start-look --- (round three M2.2: the start look's six balls of size 7 at the card's speed 600; seed 1 in Chromium at 4.8 s, 518 bricks and 133 balls, the old 9 s's 530 and 95: the emblem is gone at 8.97 s) */, seed: 1, atSec: 4.8, tint: "#2fb7b4", card: "brB=6&brE=3&brV=600&brS=7" /* --- card-words --- (round two A5: the first visit's "smash the logo, then fix it" and brick counter, which the picture's lh=0 leaves out: the same run) (--- brick-smash-start-look --- round three M2.2: the start look, written out, so the card opens the run the page starts on at the card's speed) */ }, // --- brick-rebuild ---
  drawingMachine: { moment: "earth and venus at year 8.0: the five-petal flower of amber chords complete round the sun, the pentagram joining the five conjunction marks", query: "dmm=orbits&lh=0" /* --- card-pictures --- (round two A11: the card's dark sky) */, seed: 1, atSec: 15, tint: "#f6dc9a", card: "dmm=orbits" /* --- finales-in-clip --- (B6: the studio's start look – the orbits on their dark sky with the loop HUD) */ }, // --- drawing-machine ---
  perfectFit: { moment: "the 10 × 6 box two-thirds full of flat pentominoes, the next one on its way out of the tray", query: "lh=0", seed: 1, atSec: 5.1, camera: { y: 0.345, zoom: 1.13 }, tint: "#7a6bff", card: "" /* --- card-words --- (round two A5: with the first visit's loop HUD, the picture's lh=0 left out: the same run) */ }, // --- perfect-fit ---
};

/** The modes of `ids` (MODE_IDS) without a hero moment in `table`: the generator refuses to run while any is missing. */
export function missingHeroModes(table: Readonly<Record<string, HeroMoment | undefined>> = HERO_MOMENTS, ids: readonly string[] = MODE_IDS): string[] {
  return ids.filter((id) => !table[id]);
}

// --- card-looks ---
/**
 * The link of a mode's card (a query string without "?"): the mode, the shared look, the picture's settings – or its `card`
 * settings, the look on top of the page's start pace – and the picture's seed, so a laptop's stage (the 800 × 450 world the
 * pictures are rendered in) plays the very run the card shows. The seed stays out where that run does not end inside the clip
 * (`cardSeed: false`). The modes wall, the studio's mode picker and the landing page's picture row link here.
 */
export function cardQuery(mode: ModeId, table: Readonly<Record<string, HeroMoment | undefined>> = HERO_MOMENTS): string {
  const entry = table[mode];
  if (!entry) throw new Error(`The mode "${mode}" has no hero moment – add one to HERO_MOMENTS (src/lib/thumbnails/heroMoments.ts).`);
  return [`mode=${mode}`, HERO_BASE_QUERY, entry.card ?? entry.query, entry.cardSeed === false ? "" : `seed=${entry.seed}`].filter(Boolean).join("&");
}

/** The studio link of a mode's card, relative to the locale (for next-intl's Link): `/simulator?<cardQuery>`. */
export function cardHref(mode: ModeId): string {
  return `/simulator?${cardQuery(mode)}`;
}
// --- end card-looks ---

/** The simulator link (a query string without "?") of a mode's hero moment: the mode, the shared look, its keys and its seed. */
export function heroQuery(mode: ModeId, table: Readonly<Record<string, HeroMoment | undefined>> = HERO_MOMENTS): string {
  const entry = table[mode];
  if (!entry) throw new Error(`The mode "${mode}" has no hero moment – add one to HERO_MOMENTS (src/lib/thumbnails/heroMoments.ts).`);
  return [`mode=${mode}`, HERO_BASE_QUERY, entry.query, `seed=${entry.seed}`].filter(Boolean).join("&");
}

// --- card-pictures ---
/**
 * (round two A11) The link keys a card picture may put on top of its card's link: the HUD switches whose words a 240 px square
 * leaves out – the loop HUD, String Battle's, the Maze's, the Orbs' and Land Claim's HUD, Power Layers' sound badge and rule
 * pills (the keys a card leaves out since round two A5). Words over the arena, never the run: no engine setting
 * (lib/settings.ts engineSettingKeys), and tests/modeThumbnails.test.ts steps each dressed picture's run beside its card's.
 */
export const HERO_DRESSING_KEYS: readonly string[] = ["lh", "sbh", "mzhud", "ogHud", "lch", "plb", "plp"];

const keyOf = (pair: string) => pair.slice(0, pair.indexOf("=") >= 0 ? pair.indexOf("=") : pair.length);

/** A mode's dressing: the pairs of its entry's `query` whose key is one of HERO_DRESSING_KEYS ("lh=0"), in order. */
export function heroDressing(mode: ModeId, table: Readonly<Record<string, HeroMoment | undefined>> = HERO_MOMENTS): string[] {
  const entry = table[mode];
  if (!entry) throw new Error(`The mode "${mode}" has no hero moment – add one to HERO_MOMENTS (src/lib/thumbnails/heroMoments.ts).`);
  return entry.query.split("&").filter((pair) => pair && HERO_DRESSING_KEYS.includes(keyOf(pair)));
}

/**
 * The link a mode's card picture is rendered from (a query string without "?"): its card's link – the mode, the shared look and
 * the card's settings – with the picture's seed (a card that leaves the seed out plays a fresh run; the picture shows the
 * entry's) and the picture's dressing on top, a dressing key of the card's taking the picture's value. The picture is the run
 * the card opens with its words off, so a card cannot picture another run than it plays (round two R4: the Target and Colour
 * Match pictures showed the link base's run, not the card's seven numbers and eight segments).
 */
export function pictureQuery(mode: ModeId, table: Readonly<Record<string, HeroMoment | undefined>> = HERO_MOMENTS): string {
  const entry = table[mode];
  if (!entry) throw new Error(`The mode "${mode}" has no hero moment – add one to HERO_MOMENTS (src/lib/thumbnails/heroMoments.ts).`);
  const dressing = heroDressing(mode, table);
  const dressed = new Set([...dressing.map(keyOf), "seed"]);
  const card = cardQuery(mode, table).split("&").filter((pair) => pair && !dressed.has(keyOf(pair)));
  return [...card, ...dressing, `seed=${entry.seed}`].join("&");
}
// --- end card-pictures ---

/* ------------------------------------------------------------------ a clip's hero moment (the viral bot's covers) */

/** A hero picture shows the payoff on screen: this long after it lands (the burst, the banner, the shards in the air). */
export const HERO_PAYOFF_LAG_SEC = 0.25;
/** …and stays clear of a clip's last moments (the end screen, the recorder's tail). */
export const HERO_TAIL_SEC = 0.5;
/** Where in a clip without a payoff the picture is taken when the mode's card second is past its end (the payoff band's middle). */
export const HERO_BAND_SHARE = 0.85;

export type HeroMomentSource = "payoff" | "cut" | "card" | "band";

/**
 * The hero second of a clip of `clipSec`: the payoff on screen when it comes inside the clip – no later than the last moment a
 * picture may take (`clipSec` − `HERO_TAIL_SEC`), the picture up to `HERO_PAYOFF_LAG_SEC` after it; the clip's last moment when
 * it is cut before the payoff (a cliffhanger – the closest it gets) or the payoff lands in the clip's tail (the picture then
 * precedes it: "cut", not "payoff"); otherwise the mode's card second when the clip reaches it, else the middle of the payoff band.
 */
export function heroMomentSec(input: { mode: string; clipSec: number; payoffSec: number | null; cutGapSec?: number | null }): { sec: number; source: HeroMomentSource } {
  const clip = Number.isFinite(input.clipSec) && input.clipSec > 0 ? input.clipSec : 0;
  const latest = Math.max(0, clip - HERO_TAIL_SEC);
  const round = (v: number) => Math.round(Math.max(0, Math.min(latest, v)) * 1000) / 1000;
  const payoff = input.payoffSec;
  if (payoff !== null && Number.isFinite(payoff) && payoff >= 0) {
    const cut = (input.cutGapSec ?? null) !== null && (input.cutGapSec as number) > 0;
    // --- low-findings --- "the payoff on screen" only when the frame can show it: a payoff past the clip's last moment that
    // a picture may take (`latest`, before the tail) is shown as the last moment before it – the frame precedes the payoff
    if (!cut && payoff <= latest) return { sec: round(payoff + HERO_PAYOFF_LAG_SEC), source: "payoff" };
    return { sec: round(latest), source: "cut" };
  }
  const card = (HERO_MOMENTS as Readonly<Record<string, HeroMoment | undefined>>)[input.mode]?.atSec;
  if (card !== undefined && card <= latest) return { sec: round(card), source: "card" };
  return { sec: round(HERO_BAND_SHARE * clip), source: "band" };
}
