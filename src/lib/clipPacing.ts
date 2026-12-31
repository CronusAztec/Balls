import type { ModeId } from "@/lib/physics/types";
import type { SimulatorSettings } from "@/lib/settings";
import { HOOPS_LOOK } from "@/lib/physics/hoopsFields"; // --- finales-in-clip ---
import { drawingMachineLook } from "@/lib/physics/drawingMachineFields"; // --- finales-in-clip ---
import { THEME_LOOK_KEYS } from "@/lib/themes"; // --- plate-redesign --- (the colours of a look are never its run)
import { BULLSEYE_LAST_SHOT } from "@/lib/physics/modes/bullseye"; // --- finales-in-clip --- (review fix)

/*
 * --- clip-pacing --- The paces of the modes whose default run did not end inside the default 30 s clip: a visitor who opened
 * the mode and pressed Record got a clip without its ending (Countdown: 0 of 100 seeds done within 27 s; Pendulum Wave: IN
 * LINE! at 60.0 s; Merge Ring: 44–76 s). (--- pace-as-look --- round two A3a) A pace is a start look, never a link base:
 * `clipStartSettings(mode)` returns it (below), so the page starts the mode in it – a mode picked on the page, Reset, and the
 * site's own links into the mode (lib/studioLooks.ts startSettings and startQuery) –, while `defaultSettings(mode)`
 * (lib/settings.ts), what a bare `?mode=` link, a share code, a project file and a preset that leaves the field out read,
 * keeps the mode's own values, as 1.17.0 wrote them: a link made before the paces or since replays the run it showed. The
 * bot's plans and the templates' words build on the pace (bot/planner.ts recipeSettings, agentKit/studioKit.ts), and the
 * bot's links name it (clipShareUrl). A link, card, gallery entry or daily look that plays a pace names it.
 *
 * Not here, on purpose: Classic and Accumulation (their start looks are clipStartSettings' own, below). Classic is the page's
 * first mode and the run half the product is measured on – the bot's ring recipes and their plans in the crew's role-eval
 * corpus (tests/fixtures/crew, which a recorded eval answers byte for byte), the daily deals, the split-screen arenas, the
 * characters' reactions: the plans build on a pace, so a pace there is a new run in all of them. Measured for the day its
 * default can move: gap 1.0 rad at ball speed 500 with the seven rings brings 88 of 100 seeds out by 27 s (now: 0), median
 * 18.2 s, none under 8 s, the first ring broken at a median 1.1 s (6.5 s); a link gets that run today with `gap=1&s=500`, and the
 * gallery's Ring Ladder card plays it with the ring sounds. (Tried as the default: every ring recipe names its own gap and
 * speed, so no plan's run moves, but their share links are written against the defaults – `s=500` falls out, `gap=0.4` comes
 * in – and so are the briefs a recorded crew eval answered.) Accumulation runs in the same recipes, and its length is the luck of
 * one gap: a 3 s timer, gap 0.35 and speed 450 bring 79 of 100 in (now 63).
 *
 * Only start looks: the modes' own constants (DEFAULT_PENDULUM_SETTINGS, DEFAULT_MERGE_RING_SETTINGS …), the link base and the
 * fingerprint recipe's config (lib/agentKit/fingerprint.ts) are what they were, so no pinned run moves.
 *
 * Measured with the seed finder's own engine on seeds 1–100 (Merge Ring and Spiral Glass: 1–40) in the laptop world
 * (800 × 450) and the phone world (450 × 450), which agree for these modes; "inside" means the run's own end by 27 s, so the
 * end banner's 2 s still fit a 30 s clip:
 *
 *  - target (Countdown): 7 numbers at ball speed 700 – 94 of 100 inside (0), median 17.6 s, the first hit at a median 1.8 s
 *    (13.1 s).
 *  - colorMatch: 8 segments in 3 colours at ball speed 700 – 87 of 100 inside (0; 9 of 100 were out within 90 s), median
 *    19.0 s, none under 8 s, the first match at a median 0.7 s (4.1 s).
 *  - pendulum: a 24 s cycle with 20 swings of the slowest bob (the same swing rate as 51 in 60 s) – IN LINE! at 24.0 s.
 *  - polyrhythm: a 24 s cycle – IN PHASE! at 24.0 s (30.0 s: one frame after a 30 s clip's last).
 *  - mergeRing (--- merge-ring-staged ---): its own 7 tiers, a ball every 0.4 s, three spawn tiers and gravity 3 – a verdict by
 *    27 s on 58 of 60 seeds, 37 final forms (13.5–23.7 s) and 23 overflows (14.9–33.4 s): the question has two answers.
 *    6 tiers at 0.6 s gave FINAL FORM on 40 of 40 at 17.0–26.5 s, a question with one answer; 7 tiers at 0.9 s ran 44–76 s,
 *    13 of 24 an overflow. (The audit's 0.4 s, gravity 1.5 and three spawn tiers: 14 final forms and 15 overflows of 30.)
 *  - territory (--- territory-swing ---; its run moved too: a power fires on the border, into the other colour): a reach of 4
 *    tiles every 2 s – seeds 1–48, the phone world: a winner by 5 % or more on 37 (27 with the old powers at 3 and 3), both
 *    sides ahead by 5 % at some point on 47 (6), 15 lead changes (4), 1,545 tiles flipped (221). Not its length: its promise.
 *  - spiralGlass: glass of 1 hit – GLASS CLEARED on 40 of 40 at 22.9–24.7 s (2 hits: 31.7–33.2 s), the first multiply at 7.3 s
 *    (11.1 s).
 *  - shatter (--- shatter-demolition ---, its run moved: a bounce no longer sticks to a ring): 6 rings of 36 segments that take 2
 *    hits, and (--- shatter-even-bricks --- review fix B3) the inner rings in bricks as long as the outer ring's – 47 of 50
 *    runs (seeds 1–50; the rings follow the shorter side, the same 450 px in both worlds) end by 27 s with the 1.5 s collapse,
 *    median 13.3 s, the ball out of the smallest ring at a median 3.2 s; about 10 hits a second, at most 2 in a frame. With
 *    36 segments on every ring the smallest one held the ball for half the run (out at a median 8.9 s, the run 18.6 s), and
 *    3 hits a segment ran a median 35 s. The old 10 rings sit closer than the ball is wide (15 px apart for a 16 px ball):
 *    wedged, it touched two rings every pass. With the fix and the old defaults (10 rings of 18 one-hit segments) a run was
 *    over in a median 10.1 s; 6 rings of one hit, 7.2 s.
 */
export function clipPacingDefaults(mode: ModeId): Partial<SimulatorSettings> {
  switch (mode) {
    case "target":
      return { targetCount: 7, ballSpeed: 700, ...RING_LOOK };
    case "colorMatch":
      return { colorMatchSegments: 8, colorMatchColorCount: 3, ballSpeed: 700, ...RING_LOOK };
    case "pendulum":
      return { pwCycleSeconds: 24, pwBaseOscillations: 20 };
    case "polyrhythm":
      return { prCycleSeconds: 24 };
    case "mergeRing":
      return MERGE_RING_PACE; // --- merge-ring-staged ---
    case "spiralGlass":
      return { sgGlassHp: 1 };
    case "shatter":
      return SHATTER_PACE; // --- shatter-demolition ---
    case "territory":
      return TERRITORY_PACE; // --- territory-swing ---
    // --- finales-in-clip --- (B6)
    case "runner":
      return RUNNER_PACE;
    case "vortex":
      return VORTEX_PACE;
    case "bullseye":
      return BULLSEYE_PACE;
    case "race":
      return RACE_PACE;
    case "journey":
      return JOURNEY_PACE;
    case "orbGrid":
      return ORB_GRID_PACE;
    case "maze":
      return MAZE_PACE;
    case "paddle":
      return PADDLE_PACE;
    // --- end finales-in-clip ---
    default:
      return NONE;
  }
}

const NONE: Partial<SimulatorSettings> = Object.freeze({});
/**
 * --- merge-ring-staged --- Merge Ring's page pace: the mode's seven tiers, a ball every 0.4 s (the chute's own pace: the next
 * ball waits for the one before it), three spawn tiers and gravity 3 – a question with two answers inside the clip.
 */
const MERGE_RING_PACE: Partial<SimulatorSettings> = Object.freeze({ mrInterval: 0.4, mrSpawnTiers: 3, mrGravity: 3 });
/**
 * --- territory-swing --- Territory's page pace: a power every 2 s with a reach of 4 tiles. (--- pace-as-look --- round two A4b)
 * The mode's own 3 and 3 stay its link base, what a bare link reads; the bot's who-wins-territory template plays this pace and
 * names it in its own settings and links (bot/templates.ts territorySettings: tyRadius 4, tyPowerEvery 2). No playbook recipe
 * plays the mode (the one called territory plays Capture the Flag).
 */
const TERRITORY_PACE: Partial<SimulatorSettings> = Object.freeze({ tyRadius: 4, tyPowerEvery: 2 });
/**
 * --- shatter-demolition --- Shatter's page pace: six rings (a ball fits between them), 36 segments a ring, two hits a segment,
 * and (--- shatter-even-bricks ---) the inner rings in bricks as long as the outer ring's.
 */
const SHATTER_PACE: Partial<SimulatorSettings> = Object.freeze({ wallCount: 6, shatterSegments: 36, shatterHits: 2, shatterEvenBricks: true /* --- shatter-even-bricks --- (review fix B3) */ });
// --- finales-in-clip --- (B6) the page paces of the modes whose finale fell after the default clip (measured: the comment above)
/** Beat Runner: a level of 18 obstacles that takes an obstacle on most beats (the mode's own 24 at 0.6 stay). */
const RUNNER_PACE: Partial<SimulatorSettings> = Object.freeze({ runnerObstacles: 18, runnerDensity: 0.85 });
/** Sound Vortex: the ring release – rainbow rings of 6, 12 and 24 marbles, one cycle of 22.5 s (the mode's own stagger stays). */
const VORTEX_PACE: Partial<SimulatorSettings> = Object.freeze({ vxRelease: "rings" } as const);
/**
 * Bullseye: ten shots, the last one steered into the bull (the mode's own 12 shots and no rig stay). (--- review fix --- the last
 * shot by name, BULLSEYE_LAST_SHOT: a visitor who changes Shots still gets the bull on the last one, never mid-run or not at all.)
 */
const BULLSEYE_PACE: Partial<SimulatorSettings> = Object.freeze({ byShots: 10, byPerfect: BULLSEYE_LAST_SHOT });
/** Race: a track of 6 screens (the mode's own 8 stay). */
const RACE_PACE: Partial<SimulatorSettings> = Object.freeze({ rcTrackLength: 6 });
/** Journey: five stages and home – rings, pegs, glass, multipliers, funnel (the mode's own seven stay). */
const JOURNEY_PACE: Partial<SimulatorSettings> = Object.freeze({ journeyStages: "rings,pegs,glass,multipliers,funnel,home" });
/** Bouncing Orbs: a 26 s cycle, so the landing, its card and its chord land inside the clip (the mode's own 30 s stay). */
const ORB_GRID_PACE: Partial<SimulatorSettings> = Object.freeze({ ogCycle: 26 });
/**
 * Maze: the run ends at the first ball out, the clip limit 25 s (the mode's own: every ball out, 60 s). (--- review fix --- and 14
 * columns, the mode's own 12: seeds 1–60, the finder's world – the first ball out under 10 s on 12 runs, 23 at 12 columns; a median
 * run of 14.6 s, 12.2 s; 2 time-ups as before, every run over by 27.5 s. 16 columns: a median 16.9 s, but 8 time-ups.)
 */
const MAZE_PACE: Partial<SimulatorSettings> = Object.freeze({ mzFirstOut: true, mzDuration: 25, mzCols: 14 });
/** Paddle Keep-Up: a goal of 20 catches – a win card or GAME OVER, the question every run answers (the mode's own: no goal). */
const PADDLE_PACE: Partial<SimulatorSettings> = Object.freeze({ pdGoal: 20 });
// --- end finales-in-clip ---

// --- finder-target --- (review fix B6)
/**
 * Find Simulation's target (s) on a paced mode's own page pace: the page's 30 s found no run where the pace ends every run well
 * inside the clip (Beat Runner 0 of 300 within 30 ± 0.5 s, Paddle Keep-Up 0 of 300, Bullseye, Journey and the Maze 0 of 150), so
 * the search went through its 1,000 seeds and said "closest X s". Picked from the page's default runs, seeds 1–40 in the finder's
 * worlds (800 × 600 and 450 × 450), as the target with the most runs within its ± 0.5 s:
 *  - runner 22 (10 of 40; median 22.1 s), paddle 28 (11; 26.4 s, the wins at 20 catches), bullseye 25 (11 and 19; 25.3 and 24.7 s),
 *    journey 21 (6 and 8; 22.9 and 20.6 s), maze 15 (6; 14.6 s), race 22 (11 and 10; 22.1 s);
 *  - one length on every seed: Sound Vortex 22.5 (its ring cycle), Pendulum Wave and Polyrhythm 24 (one cycle);
 *  - the earlier paces: Countdown 20 (4 and 6; 24.6 and 19.3 s), Color Match 22 (2 and 3; 28.8 and 18.7 s), Merge Ring 23 (5 and 6),
 *    Spiral Glass 24 (24 and 27), Shatter 15 (2 and 6; 17.4 and 14.6 s).
 * (Territory's countdown is 30 s on every seed, and Bouncing Orbs' rhythm field never ends: the page's 30 stays.) Only while the
 * mode's run fields are at their page pace (`clipPacingDefaults()`; the ring modes' glow is a look): a link that sets its own
 * course keeps the page's 30, and (--- pace-as-look ---) a bare link, which plays the link base, gets the target of the look
 * whose run it plays (`LOOK_FIND_SEC`: Pendulum Wave's 60 s cycle is the run of 1.17.0's galaxy-pendulum, Race's and Beat Runner's
 * are their Challenge looks', 1.17.0's deals; A-g2 review) or else the page's 30. Simulator.tsx sets it when the page starts a mode (a
 * first visit, a mode picked), and (--- find-target-follows --- round two A2b) whenever another run comes onto the page while
 * the target is still the page's own.
 */
export const DEFAULT_FIND_SEC = 30;
const PACED_FIND_SEC: Readonly<Partial<Record<ModeId, number>>> = Object.freeze({
  target: 20,
  colorMatch: 22,
  pendulum: 24,
  polyrhythm: 24,
  mergeRing: 23,
  spiralGlass: 24,
  shatter: 15,
  runner: 22,
  vortex: 22.5,
  bullseye: 25,
  race: 22,
  journey: 21,
  maze: 15,
  paddle: 28,
});
/**
 * The fields of a pace or a start look that are its look, not its run: the ring modes' glow, and (--- find-target-follows ---
 * round two A2b) the sounds, effects and camera of the start looks with a target – each measured to leave the run as it is (the
 * same run lengths on seeds 1–12; tests/clipPacing.test.ts keeps it so), so a visitor who turns one off keeps the run's target.
 */
const LOOK_ONLY_FIELDS: ReadonlySet<string> = new Set([
  "showGlow",
  "wallThickness", // --- aimed-launch --- (round two A10a: Accumulation's start look draws the card's thicker ring; the physics never reads it)
  // --- find-target-follows --- (round two A2b)
  "screenShake", "wallBreakStyle", "ringSound", // classic
  "growHue", "growMarkers", "growPitch", // grow
  "glassLead", // glass (the leading camera)
  "cpSquishy", "cpPulse", // collide
  "rainbowLines", // lines
  "sbBadge", // --- string-battle-first-look --- (round four M1.1, D4: String Battle's start look leaves its badge off; the engine never reads it)
  "flSound", "flOdds", // --- heavy-rules --- (Fight League's start look: the struck sounds and no win chance line; the fight reads neither)
  "mzTrailOwn", // --- maze-own-trails --- (round four M1.2, D12: the Maze's start look paints each racer's own colour; the engine only hands it to the drawing)
  // --- plate-redesign --- the theme, its colours and its background: the same run in every theme (tests/startLookPlate.test.ts), so
  // a visitor who picks Neon on a start look keeps its Find target and its paced ending, and Reset Category still knows the run
  ...THEME_LOOK_KEYS,
]);
/** --- find-target-follows --- (A-g1 review) Whether a field of a pace or a start look is its look, not its run (`LOOK_ONLY_FIELDS`). */
export function isLookOnlyField(key: string): boolean {
  return LOOK_ONLY_FIELDS.has(key);
}
/**
 * (D3 review) The targets of the start looks that end a run (`clipStartSettings()`), while the run's fields are the start
 * look's: Lines' string art (rainbow strings, ball speed 700, 64 strings: rlines, s, lns) and Paint's full canvas (ball 12,
 * speed 600, Guide to the Gaps: r, s, pgu). The page's 30 found no Lines run (seeds 13–112: 22.1–24.8 s, none within 30 ± 0.5 s)
 * and Paint's only one at 29.5 s, its FULL CANVAS! in the clip's last half-second. Seeds 1–200 in the page's worlds (800 × 450
 * and 450 × 450 agree: the ring follows the shorter side), as the target with the most runs within its ± 0.5 s: Lines 23.5 (100
 * of 200; median 23.6 s, 21.6–25.6 s), Paint 21 (35 of 200; median 21.3 s, 15.4–29.5 s). Paint's link base (full in 73–118 s)
 * and Lines' (endless) keep the page's 30. --- portal-options --- (round three M3.1) Portal's five pairs of the link base's four
 * jumps at ball speed 600 (ptc, s): 16, the target with the most runs on seeds 1–600 in both worlds, which play it the same, in Node
 * and in Chromium (120 of 1,200; median 15.95 s, 4.7–34.4 s; 30 s: 4). Seeds 1–200 alone put 12.5 first (48 of 400, 16 s: 34), a
 * peak that 600 seeds do not keep (92 of 1,200). Its five pairs of three jumps before: 16.5 (17 of 200; median 18.2 s, 4.0–39.8 s;
 * 30 s: 5). Its link base keeps the page's 30.
 *
 * --- find-target-follows --- (round two A2b) The other start looks that end a run, measured the same way (seeds 1–100 in both
 * worlds, through the page's own request, lib/simulation/pageFinderRequest.ts; A-g1 review: the target at or above the Find
 * slider's 10 s with the most runs within ± 0.5 s, so Accumulation's peak at 7.5 s, 18 of 200, is left out), where the page's 30
 * found almost none: Classic's Ring Ladder 18 (27 of 200; median 17.8 s; 30 s: 1), Accumulation 14.5 (12; 15.5 s, 0.4–88 s;
 * 30 s: 4; --- aimed-launch --- round two A10a: 15.5 on the aimed launch at speed 500, seeds 1–200 in both worlds – 20 of 400,
 * median 13.7 s, 3.4–60 s; 30 s: 5; 10 s holds 28 and 17 s 24, but neither lands one of tests/clipPacing.test.ts's 12 seeds;
 * A-g7 review: 18 of 400 with the launch forecast and the 60-degree fan, 10 s 30 and 17 s 24, still landing none of them),
 * Multiply's race 19 (82; 19.4 s; 0), Grow's fill 19.5 (114; 19.2 s; 0), the Circle Illusion's staged build 16 (its
 * four cycles on every seed; 30 s: "always 16.0 s"), Collision Playground's pour 19.5 (192; 19.4 s; 0), Bouncing Shapes' square
 * box 19.5 (46; 21.5 s; 0), Glass Smash 24 (50; 23.5 s; 0), Conveyor Belt 24 (69; 23.9 s; 0) and Capture the Flag 20 (12; 21.9 s,
 * 6.8–32 s; 30 s: 8 – no length stands out below the time limit, so the game's typical one). Spinning Hoops, Drawing Machines and
 * the Wave Tank loop (the finder reads them as endless) and Beat Machines (its search fits whole loops to any target) keep the
 * page's 30. (--- weak-start-looks --- round two A8b: Spinning Hoops' start look ends since, at 30.0 s on every seed, a fixed
 * length the page's 30 already names. --- hoops-payoff-end --- round four M1.3: it ends at 19.0 s on every seed since, a fixed
 * length – the ramp and the hold, `hoopsSchedule().cycle` –, so the page's 30 would find nothing: the finder answers a fixed
 * length at once, with no seed (finder.ts `fixedRunDurationSec`). Its target is that length, 19 – M1 review: by the fields that
 * fix it, a row of `LOOK_FIND_SEC`, not here, where every field of the start look counts, its page dressing too, and a reload,
 * the card's link, a carried theme or a background lost it.)
 *
 * --- weak-start-looks --- (round two A8a) The start looks added since, measured the same way: Multipliers' three balls into ten
 * rows 17.5 (19 of 200; median 18.0 s, 7.2–51.0 s; 30 s: 1 – 17 s holds 23, but lands none of tests/clipPacing.test.ts's 12
 * seeds), Power Layers' 400 layers 10.8 (its length on every seed, planned at its start; 30 s: "always 10.8 s"), and Grow's fill
 * from 20 % at 3 % 20 (96 of 200; median 19.6 s, 17.8–20.8 s; 30 s: 0; its earlier 19.5: 90).
 *
 * --- paced-start-looks --- (round two A9) The start looks of two paced modes whose run fields go beyond their pace, which would
 * otherwise get the pace's target, seeds 1–40 in both worlds (which play them the same): Paddle Keep-Up's skill 0.85 25 (44 of
 * 80; median 25.4 s, 24.5–29.0 s; the pace's 28: 4; 30 s: 0 – its card, the spin of 1 on top, lands 34 there and 36 at 24.5),
 * and Bullseye's shot every 1.4 s 17.5 (52 of 80; median 17.6 s, 16.8–19.4 s; the pace's 25: 0). Polyrhythm's arcs and Race's
 * track without its standings and mini-map play the pace's run, so they keep its 24 and 22.
 *
 * --- steady-verdict --- (round two A10b) String Battle's clip limit of 25 s, seeds 1–100 in both worlds (which play it the same):
 * 25 (110 of 200: the 108 battles judged at the limit and two knocked out after 24.5 s; median 25.0 s, 6.8–25.0 s; 30 s: 0). 24.5
 * holds 112, two more knockouts, but 25 is the Clip Limit's own second, the number the panel shows next to it. (Round two Z1c:
 * with the steady verdict on again, the same runs to the frame – it judges at the same second – so the same 25.)
 *
 * --- battle-in-clip --- (round three M1.2) Square Battle Royale's twelve squares at ball speed 700, seeds 1–200 in both worlds
 * (which play it the same, in Node and in Chromium): 17.5, the median run (17.48 s) rounded to the Find slider's 0.5 s – 28 of 400
 * within ± 0.5 s, 8.4–28.4 s; 30 s: 0. No length stands out (18 s holds 42, 15 s 40), so the battle's typical one, as for
 * Capture the Flag. The link base, eight squares at speed 400, keeps the page's 30.
 */
const START_FIND_SEC: Readonly<Partial<Record<ModeId, number>>> = Object.freeze({
  lines: 23.5,
  paint: 21,
  portal: 16, // --- portal-options --- (round three M3.1: 16.5 on five pairs of three jumps)
  // --- find-target-follows --- (round two A2b)
  classic: 18,
  accumulation: 15.5, // (--- aimed-launch --- round two A10a: 14.5 before, at speed 450 without the aimed launch)
  multiply: 19,
  grow: 20, // (--- weak-start-looks --- round two A8a: 19.5 from 15 % at 4 %)
  illusion: 16,
  collide: 19.5,
  box: 19.5,
  glass: 24,
  conveyor: 24,
  ctf: 20,
  // --- weak-start-looks --- (round two A8a)
  multipliers: 17.5,
  powerLayers: 10.8,
  // --- paced-start-looks --- (round two A9)
  paddle: 25,
  bullseye: 17.5,
  // --- steady-verdict --- (round two A10b)
  stringBattle: 25,
  // --- battle-in-clip --- (round three M1.2)
  battle: 17.5,
});

// --- find-target-follows --- (round two A2b)
/** A look's own target: the fields that make its run (every one must match: the pace's or the start look's and the look's own) and the target measured on it. */
interface LookFindTarget {
  /**
   * The look of the studio's Looks row it was measured on (src/content/looks.ts): the card, a gallery preset, the daily look;
   * (--- gallery-in-clip --- round two A6) or "link" for a run only a link plays now: a bare `?mode=` (the link base) or a gallery
   * preset's 1.17.0 link, whose look plays another run since; (--- find-target-follows --- round two A8a) or the link base of a mode
   * without a start look, which its page starts on too (Ball Drop's, Land Claim's wall); (round three M1.2) or a layout of it that
   * no look of the row plays, picked in the panel or named by a link (Land Claim's pyramid); (--- find-every-look --- round four
   * M3.1) or "lab" for a Mode Lab game that only the lab's own picker opens (no look of the row plays it). (--- challenge-on-start
   * --- round four M3.2, D2) The Challenge look plays on the start look since (lib/studioLooks.ts lookSettings): a "daily" entry on
   * the link base's run is the daily deal's, which a `daily=` link and Play today's seed play; the Challenge look's own follow.
   */
  look: string;
  run: Partial<SimulatorSettings>;
  sec: number;
}
/**
 * The targets of the looks of the Looks row (a card, a gallery preset, the Challenge look) whose run is not the one their mode's
 * target was measured on, where that target, or the page's 30, finds almost none: once a look is on the page, Find's target
 * follows it (Simulator.tsx, `nextFindTarget`), so it is the look's own. Seeds 1–100 in the page's two worlds (800 × 450 and
 * 450 × 450, which agree for these looks), through the page's own request (lib/simulation/pageFinderRequest.ts), as the target at
 * or above the Find slider's 10 s (RANGES.findDuration's minimum) with the most runs within its ± 0.5 s (the first of a tie; A-g1
 * review: below it, the Bullseye card's 9.5 s, its run before round two A5, holds 112 runs of 200 and the Maze card's 7 s 24);
 * in brackets the runs within ± 0.5 s of 200, then those of the target the look would get without its entry. A fixed-length run
 * (Pendulum Wave's 60 s, the Polyrhythm's 12 s) gets its own length. (Not here: looks the page's 30 already finds – Vortex's
 * Challenge look 82 –, Portal's Challenge look, which is its link base (16 s: 2, 30 s: 4 – round three M3.1; 16.5 s: 6 before –;
 * the link base keeps the page's 30),
 * and the endless looks.)
 * --- gallery-in-clip --- (round two A6) The gallery's looks that end in their clip now, measured the same way: Neon Escape, Rainbow
 * String Art, Paint the Circle, Matrix Growth, Squishy Pastel Orbs, Retro Countdown Squares and the Ten-Racer Grand Prix (A
 * look's 12 seeds of tests/clipPacing.test.ts must land one run too: Retro Countdown Squares' 17.5 s, 40 of 200, lands none of
 * them, so it takes 16 s, 38; the Grand Prix's 24 s lands one, the race pace's 22 s none.) Aurora Galaxy Wave, Neon Vortex and
 * Aurora Portals play their mode's start look and take its target. The entries of their 1.17.0 runs stay for those links.
 * --- looks-in-clip --- (round three M1.1) Three gallery looks re-paced to end inside their clip, measured the same way on seeds
 * 1–200 in both worlds, in Node and in Chromium (which play them the same); in brackets the runs within ± 0.5 s of 400, then
 * those of the page's 30. Neon Escape at ball speed 650: 13 (82; 0 – 13.5 s holds 81; its run at speed 500 keeps its 21 as a link
 * entry). Sunset Keep-Up with a goal of 15 catches: 21.5 (108; 0); its run without a goal is the Challenge look's and keeps its
 * 19.5. Four in the Maze with a clip limit of 25 s: 27.5 (238; 0), the length of the 234 runs the limit ends, 2.5 s after it (27 s
 * holds 252, but those 234 sit on the very edge of its ± 0.5 s; with the 60 s limit the page's 30 found 16 of 400). Neon Web plays
 * String Battle's start look on the neon style and takes its 25 by the link entry.
 * --- find-target-follows --- (round three M1.2) Three runs that never come near the page's 30, so Find went through its 1,000
 * seeds and said "closest": Ball Drop's card look (its Challenge look too), Marimba Pachinko and Land Claim's pyramid. Seeds 1–200
 * in both worlds through the page's own request, in Node and in Chromium (which play some seeds of these two modes differently;
 * the medians agree), each at its median run rounded to the Find slider's 0.5 s; in brackets the runs within ± 0.5 s of 400 in
 * Node and in Chromium, then those of the page's 30. The card look 14 (98 and 97; 0 – median 14.17 s; 13 s holds 112 and 114),
 * Marimba Pachinko 15.5 (77 and 84; 0 – median 15.63 s; 14.5 s holds 88 and 84), the pyramid 17.5 (286 and 287; 0 – median 17.27
 * and 17.28 s, the target with the most runs too). Not fixed, since no entry can: Land Claim's card look and Four Flags are over
 * in 6.7–9.6 s on every seed, under the Find slider's 10 s. (--- claim-in-clip --- round four M3.2: one ball a country since, over
 * at 14.0–18.8 s, with an entry of 16.)
 */
const LOOK_FIND_SEC: Readonly<Partial<Record<ModeId, readonly LookFindTarget[]>>> = Object.freeze({
  classic: [
    { look: "daily", run: { wallCount: 5, gapSize: 0.4, ballSpeed: 500 }, sec: 36 }, // (13; 30 s: 3) median 43.9 s
    // --- challenge-on-start --- (round four M3.2, D2) the Challenge look on the start look: its five rings at the start look's gap
    // of 1.0 and speed 500. Before this entry the start look's 18 (11 of 200: the start look has every field of its run, and the
    // rings are not one of them)
    { look: "daily", run: { wallCount: 5, gapSize: 1, ballSpeed: 500 }, sec: 12 }, // (23 of 200; 30 s: 1) out at 3.2–31.0 s, median 12.35 s
    { look: "neon-escape", run: { wallCount: 8, gapSize: 1, ballSpeed: 650 }, sec: 13 }, // --- looks-in-clip --- (round three M1.1) (82 of 400; 30 s: 0) out at 4.9–29.4 s, median 14.2 s
    { look: "link", run: { wallCount: 8, gapSize: 1, ballSpeed: 500 }, sec: 21 }, // --- gallery-in-clip --- (29; 18 s: 7) the start look's pace on eight rings (--- looks-in-clip --- Neon Escape's run before round three M1.1, which its earlier links still play)
  ],
  target: [
    { look: "daily", run: { targetCount: 6, ballSpeed: 400 }, sec: 20 }, // (20; 30 s: 4)
    // --- find-every-look --- (round four M3.1) the card and Sunset Countdown: the start look's seven targets at speed 700 with the
    // card's ball of 11 (its thicker ring and trail are drawn only), which the pace's 20 s met twice in 80 runs
    { look: "card", run: { targetCount: 7, ballSpeed: 700, ballRadius: 11 }, sec: 13.5 }, // (12 of 80; 20 s: 2) over at 8.9–27.6 s, median 15.9 s
    // --- challenge-on-start --- (round four M3.2, D2) the Challenge look on the start look: its six targets at speed 700 (before, the
    // page's 30: none of 200). Seeds 1–100: 12, the most runs (seeds 1–40 alone put 17 first, 12 of 80 against 10)
    { look: "daily", run: { targetCount: 6, ballSpeed: 700 }, sec: 12 }, // (24 of 200; 17 s: 14; 30 s: 0) over at 4.5–28.8 s, median 11.8 s
  ],
  pendulum: [{ look: "link", run: { pwCycleSeconds: 60, pwBaseOscillations: 51 }, sec: 60 }], // IN LINE! at 60.0 s on every seed (--- gallery-in-clip --- a bare link and 1.17.0's galaxy-pendulum; the preset plays the page's 24 s since round two A6)
  polyrhythm: [{ look: "polygon-polyrhythm", run: { prCycleSeconds: 12, prTempos: "custom", prCustom: "3,4,5,6,7,8,9,10" }, sec: 12 }], // in phase at 12.0 s
  spiralGlass: [{ look: "card", run: { sgGlassHp: 1, sgSpeed: 1.2 }, sec: 19.5 }], // the card and Sunset Spiral (182; 24 s: 0)
  shatter: [{ look: "card", run: { ...SHATTER_PACE, ballRadius: 11 }, sec: 13 }], // (22; 15 s: 2)
  // --- aimed-launch --- (A-g7 review) the card: the start look with its six spikes (before, the start look's 15.5 s: 2 of 400
  // runs). Seeds 1–200 in both worlds: 18.5 (19 of 400), not the most-runs 10 s (22): the runs near 10 s freeze a median 6 balls,
  // those near 18.5 s 14, the card's ring of ice, and 18.5 holds the card's own seed 5 (18.95 s); 77 of 400 run past 30 s
  accumulation: [
    { look: "card", run: { accumulationTime: 3, gapSize: 0.35, ballSpeed: 500, accumulationAim: true, spikesEnabled: true, spikeCount: 6 }, sec: 18.5 },
    // --- find-every-look --- (round four M3.1) Frozen Spikes: the card's ring and six spikes at speed 450 without the aimed launch
    // (before, the page's 30: 3 of 80). Seeds 1–40 in both worlds: 17.5, the most runs at or above the slider's 10 s
    { look: "frozen-spikes", run: { accumulationTime: 3, gapSize: 0.35, ballSpeed: 450, accumulationAim: false, spikesEnabled: true, spikeCount: 6 }, sec: 17.5 }, // (6 of 80; 30 s: 3) over at 0.4–47.5 s, median 10.0 s
  ],
  runner: [
    { look: "card", run: { runnerObstacles: 18, runnerDensity: 1 }, sec: 20.5 }, // (104; 30 s: 0)
    { look: "retro-runner", run: { runnerObstacles: 24, runnerDensity: 1 }, sec: 25.5 }, // (86; 0)
    // (A-g2 review) the Challenge look (face=cute on the link base, 1.17.0's deal: lib/dailyCore.ts) and a bare `?mode=runner`:
    // 1.17.0's course, every run field at its link-base value (before, the page's 30); none of the 200 runs ends by 27 s
    { look: "daily", run: { runnerObstacles: 24, runnerDensity: 0.6, runnerSpeed: 9, runnerJump: 2.6 }, sec: 32 }, // (44; 30 s: 20) median 32.1 s, 27.6–36.1 s
  ],
  // (A-g2 review) the Challenge look (glow on the link base, 1.17.0's deal) and a bare `?mode=race`: 1.17.0's eight screens
  race: [
    { look: "daily", run: { rcRacers: 8, rcTrackLength: 8, rcLaps: 1, rcWinner: -1 }, sec: 27.5 }, // (40; 30 s: 20) median 28.4 s, 23.5–37.0 s
    { look: "grand-prix", run: { rcRacers: 10, rcTrackLength: 6, rcLaps: 1, rcWinner: -1 }, sec: 24 }, // --- gallery-in-clip --- (44; 22 s: 39) ten racers on the pace's 6 screens
  ],
  vortex: [{ look: "link", run: { vxRelease: "stagger", vxBalls: 20 }, sec: 41.5 }], // (98; 0) (--- gallery-in-clip --- 1.17.0's neon-vortex; the preset plays the ring release since round two A6)
  bullseye: [
    // (--- card-looks --- round two A5: the card plays the start look's run, so the pace's 25 – --- paced-start-looks --- round two
    // A9: the start look's own 17.5 since; its earlier run, a shot every 0.4 s and the bull on shot 2, had 10 here)
    { look: "candy-darts", run: { byShots: 12, byPerfect: 2, byInterval: 0.4 }, sec: 10.5 }, // (94; 0)
  ],
  journey: [{ look: "card", run: { journeyStages: "rings-l,glass,pegs,home" }, sec: 22.5 }], // the card and Pastel Commute (42; 0)
  // --- steady-verdict --- (round two A10b) the String Circle judged at its clip limit, with the steady verdict or without: every
  // battle over at 25.0 s but four knocked out at 22.8–24.9 s (198 of 200 within ± 0.5 s; 30 s: 0, so Find on the card found nothing).
  // (Round two Z1c) and the start look's battle without the steady verdict, the run of every 1.17.0 link with sbd=25: the start
  // look's 25 (the steady verdict judges at the same second, so the runs are the same; 30 s: 0)
  stringBattle: [
    { look: "card", run: { sbStyle: "circle", sbDuration: 25 }, sec: 25 },
    { look: "link", run: { sbDuration: 25 }, sec: 25 },
  ],
  maze: [
    { look: "card", run: { mzFirstOut: true, mzDuration: 25, mzCols: 12, mzBalls: 4 }, sec: 10.5 }, // (20; 0)
    // --- looks-in-clip --- (round three M1.1) Four in the Maze: every ball out or the clip limit of 25 s, which ends 234 of 400 runs
    // at 27.5 s (without the entry the page's 30 searched its 1,000 seeds for a run the limit cannot play)
    { look: "red-maze-race", run: { mzFirstOut: false, mzDuration: 25, mzCols: 12, mzBalls: 4 }, sec: 27.5 }, // (238 of 400; 0) over at 11.3–27.5 s
  ],
  // (A-g2 review) the Challenge look (pdsp=1 on the link base, 1.17.0's deal: lib/dailyCore.ts) plays this run too, and 19.5 s is
  // its best target as well (12 of 200; 30 s: 2), median 28.8 s (--- looks-in-clip --- round three M1.1: it is the Challenge look's
  // alone now, and the run of Sunset Keep-Up's earlier links; the preset plays to 15 catches, with a target of its own)
  paddle: [
    { look: "daily", run: { pdGoal: 0, pdSpin: 1 }, sec: 19.5 }, // (12; 2) game over at 10–54 s
    { look: "sunset-keep-up", run: { pdGoal: 15, pdSpin: 1 }, sec: 21.5 }, // --- looks-in-clip --- (round three M1.1) (108 of 400; 30 s: 0) over at 6.7–23.9 s, median 21.3 s
  ],
  paint: [
    { look: "link", run: { ballRadius: 14, ballSpeed: 400, paintGuide: false, gravity: 100 }, sec: 67.5 }, // (20; 0) full at 47–86 s (--- gallery-in-clip --- 1.17.0's rainbow-paint)
    { look: "rainbow-paint", run: { ballRadius: 14, ballSpeed: 600, paintGuide: true, gravity: 100 }, sec: 16 }, // --- gallery-in-clip --- (44; 30 s: 0) full at 12.9–21.2 s (A-g5 review: at speed 400, 24 s: 34; full at 17.9–36.9 s)
  ],
  // --- gallery-in-clip --- (round two A6)
  lines: [{ look: "string-art", run: { ballSpeed: 800, ballRadius: 6, lnStrings: 64 }, sec: 21 }], // (112; 30 s: 0) over at 19.0–22.4 s
  grow: [{ look: "matrix-grow", run: { growLaw: "multiply", growOnFill: "finish", growStep: 11, growStart: 5 }, sec: 14 }], // (92; 0) full at 11.7–14.9 s
  collide: [{ look: "squishy-orbs", run: { cpPourAt: 14, cpAntiCollisionAt: 0, cpSyncStart: false }, sec: 21.5 }], // (80 of 80, seeds 1–40; 0) empty at 21.2–22.0 s
  box: [{ look: "countdown-squares", run: { boxShapeCount: 4, boxGrowPerHit: 3, ballSpeed: 575, boxAspect: 0.56 }, sec: 16 }], // (38; 0) over at 14.1–21.5 s
  // --- end gallery-in-clip ---
  illusion: [{ look: "hidden-heart", run: { ilStage: false, ilCycles: 0, ilType: "whitespace", ilPattern: "heart" }, sec: 21 }], // (78; 0)
  conveyor: [
    { look: "pastel-conveyor", run: { cvInterval: 1, cvMaxBalls: 12 }, sec: 21 }, // (93; 0)
    { look: "bowl-overflow", run: { cvInterval: 0.5, cvMaxBalls: 40, cvArena: "bowl" }, sec: 25.5 }, // (109; 0)
  ],
  // --- find-target-follows --- (round two A8a, from lib/bot/makeClip.ts, where only Make me a clip searched with them: the Find
  // panel searched these runs for the page's 30 and found none) the link bases of two modes without a start look, which their
  // pages start on: every field of the course at its link-base value (tests/clipPacing.test.ts checks them against
  // defaultSettings), so another Drop course and Land Claim's other rules keep the page's 30 (round three M1.2: two more Drop
  // courses and the pyramid have entries of their own, below). Seeds 1–60 in both worlds:
  drop: [
    { look: "link", run: { dropBallCount: 12, dropSizeVariation: 0.5, dropGravityVariation: 0.5, dropRows: 7, dropSpawnInterval: 0.4, dropLoop: false }, sec: 14.5 }, // (37 of 120; 30 s: 0) every run over at 12.5–17.6 s, median 14.5 s
    // --- find-target-follows --- (round three M1.2) the courses of the card and the Challenge look (sixteen balls, one every
    // 0.2 s) and of Marimba Pachinko (twenty-four, one every 0.15 s): every field of the course again, since each one moves the
    // run (measured on seeds 1–4) and a looped course never ends, so another course keeps the page's 30. Seeds 1–200 in both worlds
    { look: "card", run: { dropBallCount: 16, dropSizeVariation: 0.7, dropGravityVariation: 0.5, dropRows: 7, dropSpawnInterval: 0.2, dropLoop: false }, sec: 14 }, // (98 of 400; 30 s: 0) every run over at 11.1–21.3 s, median 14.2 s
    { look: "marimba-pachinko", run: { dropBallCount: 24, dropSizeVariation: 0.8, dropGravityVariation: 0.5, dropRows: 7, dropSpawnInterval: 0.15, dropLoop: false }, sec: 15.5 }, // (77 of 400; 30 s: 0) every run over at 11.6–24.8 s, median 15.6 s
  ],
  landClaim: [
    { look: "link", run: { lcLayout: "wall", lcCols: 24, lcRows: 12, lcArena: "square", lcTeams: 4, lcBalls: 3, lcRule: "knock", lcEvery: 8, lcDuration: 60 }, sec: 10 }, // (64 of 120; 0) every battle decided at 9.0–12.4 s, median 10.3 s
    // --- find-target-follows --- (round three M1.2) the pyramid layout on the link base's numbers: the fields its run reads (each
    // one moves it on seeds 1–4, and a time limit under the run's length would cut it; a rebuilt pyramid plays to the limit), not
    // the wall's columns, rows, arena and rule, which it never reads. Seeds 1–200 in both worlds
    { look: "link", run: { lcLayout: "pyramid", lcTeams: 4, lcBalls: 3, lcEvery: 8, lcDuration: 60, lcPyramidSize: 11, lcSteps: 6, lcBlocks: 1144, lcRebuild: false }, sec: 17.5 }, // (286 of 400; 30 s: 0) every pyramid eaten at 16.0–18.9 s, median 17.3 s
    // --- claim-in-clip --- (round four M3.2) the card's and Four Flags' claim on four teams with one ball a country (the claim of
    // three a country was over at 7.0–9.6 s, under the Find slider's 10 s): the wall's fields, as the link base's entry names them.
    // Seeds 1–100 in both worlds, in Node and in Chromium (which play some seeds differently; the medians agree)
    { look: "card", run: { lcLayout: "wall", lcCols: 24, lcRows: 12, lcArena: "square", lcTeams: 4, lcBalls: 1, lcRule: "claim", lcEvery: 8, lcDuration: 60 }, sec: 16 }, // (102 of 200, Chromium 95; 30 s: 0) over at 14.0–18.8 s, median 15.9 s
  ],
  // --- find-target-follows --- (round three) the 800 Layers look: a Power Layers run lasts what its settings fix, the same on
  // every seed (powerLayersFixedDurationSec: the plan's hits times the bounce period, plus the celebration), so its target is that
  // length; the fields are the ones that fix it, at the look's values (before, the page's 30: "always lasts exactly 11.8s"). A bare
  // link plays the link base's 120 layers, 8.8 s, under the Find slider's 10 s: no entry can, so it keeps the page's 30
  powerLayers: [{ look: "power-800", run: { plLayers: 800, plSequence: "double", plSpeed: 1 }, sec: 11.8 }], // ten hits in 11.8 s on every seed
  // --- hoops-payoff-end --- (round four M1.3; M1 review) Spinning Hoops' start look and card: without the return a run lasts its
  // ramp and its top hold whatever the seed (`hoopsSchedule().cycle`, the finder's `fixedRunDurationSec`), so the fields are the
  // ones that fix that length, at the look's values – its spins, beads, sounds and page dressing are not (before, START_FIND_SEC
  // asked for every field of the start look, and a reload, the card's link, a carried theme or a background gave the page's 30:
  // "Didn't find simulation – always 19.0s")
  hoops: [{ look: "card", run: { hpRamp: 18, hpHold: 1, hpReturn: false }, sec: 19 }], // the ramp of 18 s and the hold of 1 s: 19.0 s on every seed, in both worlds
  // --- find-every-look --- (round four M3.1) The looks the page's 30 found nothing on, or next to nothing: every look a visitor
  // opens (a start look, a card, the Looks row, the Challenge look, a gallery look, a Mode Lab game: lib/lookRoutes.ts
  // everyLookRoute) offers a length its runs reach (tests/clipPacing.test.ts walks them all). Seeds 1–40 in the page's two worlds
  // (800 × 450 and 450 × 450) through the page's own request, the target at or above the Find slider's 10 s with the most runs
  // within ± 0.5 s (a tie: the one nearest the median); in brackets the runs within ± 0.5 s of 80, then those of the page's 30.
  // Every field of the run at the value the look plays, the fields the engine reads (a link base's own included, as for Ball
  // Drop's), so another run keeps the page's 30 and a reload, a card, a theme or a glow keeps the look's.
  // Fight League's link base, which a bare link and every fight shared before the heavy rules play: Thor against Loki, one bout,
  // the KO finale's slow motion on – it is part of the run's length. (--- heavy-rules ---) And the start look's duel, its card's
  // too, under the heavy rules at 140 health and ball size 12: no slow finale there, so its switches are no part of the run
  fightLeague: [
    {
      look: "link",
      run: { flFighterA: "thor", flFighterB: "loki", flMatch: "1v1", flBestOf: 1, flHp: 100, flTimeCap: 90, flBoutCap: 45, flArena: "square", flSeek: 1.1, flSuddenDeath: true, flSlowMo: true, slowMotion: true, flRules: "classic", flSpeedA: 1, flSpeedB: 1, flDamageA: 1, flDamageB: 1, flAttackA: 1, flAttackB: 1, flCastA: 1, flCastB: 1 },
      sec: 17,
    }, // (22 of 80, in Chromium 21; 30 s: 0) KO at 10.5–19.1 s, median 16.2 s
    // --- heavy-rules ---
    {
      look: "start",
      run: { flRules: "heavy", flFighterA: "thor", flFighterB: "loki", flMatch: "1v1", flBestOf: 1, flHp: 140, ballRadius: 12, flTimeCap: 90, flArena: "square", flSeek: 1.1, flSuddenDeath: true, flSpeedA: 1, flSpeedB: 1, flDamageA: 1, flDamageB: 1, flAttackA: 1, flAttackB: 1, flCastA: 1, flCastB: 1 },
      sec: 14.5,
    }, // (26 of 80; 30 s: 0) KO at 9.2–17.1 s, median 13.5 s
    {
      look: "thunder-duel",
      run: { flRules: "heavy", flFighterA: "thor", flFighterB: "loki", flMatch: "1v1", flBestOf: 1, flHp: 140, ballRadius: 12, flTimeCap: 90, flArena: "circle", flSeek: 1.1, flSuddenDeath: true, flSpeedA: 1, flSpeedB: 1, flDamageA: 1, flDamageB: 1, flAttackA: 1, flAttackB: 1, flCastA: 1, flCastB: 1 },
      sec: 12.5,
    }, // (24 of 80; 30 s: 0) the round arena: KO at 9.3–14.2 s, median 11.9 s
  ],
  // Song Ring's link base (its start look, card and Aurora Song): the tune, the lap, the speed, the balls and the help (the live
  // notes are its sound alone)
  songRing: [{ look: "link", run: { srSong: "twinkle", srLapSec: 4, srSpeed: 1.2, srBalls: 1, srHelp: 0.8 }, sec: 21 }], // (22 of 80, in Chromium 22; 30 s: 0) over at 16.4–22.9 s, median 20.4 s
  // Sand Plate's link base (its start look, card and Sand Mandala): a run lasts its notes and the finale's hold whatever the seed
  // (sandPlateCycleSec, the finder's fixedRunDurationSec), so its target is that length, by the fields that fix it, like the 800
  // Layers look – before, Find answered at once "always lasts exactly 17.8s". The grains and the shake are not; the loop never ends
  sandPlate: [{ look: "link", run: { spNotes: 8, spNoteSec: 2, spLoop: false }, sec: 17.8 }], // eight notes of 2 s and the hold of 1.8 s: 17.8 s on every seed
  // Multiplier Mayhem (three balls into twelve rows) and the Challenge look's three balls on the link base's eight rows, the run
  // of its daily deal too (before, the page's 30: none of 80 runs of either)
  multipliers: [
    { look: "multiplier-mayhem", run: { mpStartBalls: 3, mpRows: 12, mpGateMix: "4,2,1,1,1,1", mpTarget: 0, ballSpeed: 400 }, sec: 20.5 }, // (13 of 80; 30 s: 0) over at 14.1–42.8 s, median 20.4 s
    { look: "daily", run: { mpStartBalls: 3, mpRows: 8, mpGateMix: "4,2,1,1,1,1", mpTarget: 0, ballSpeed: 400 }, sec: 13.5 }, // (14 of 80; 30 s: 0) over at 6.4–34.4 s, median 13.8 s
  ],
  // Circle Royale: twelve circles on the link base's ball speed 400 in the round arena (before, the page's 30: 4 of 80). No length
  // stands out (20 s holds 10), so it is one of the walk's listed exceptions: none of seeds 1–12 meets it
  battle: [
    { look: "circle-royale", run: { btCount: 12, btArena: "circle", btHp: 10, btDamage: 1, btShrink: true, btPowerUps: true, arenaNudge: 0.5, ballSpeed: 400, ballRadius: 8 }, sec: 19.5 }, // (12 of 80; 30 s: 4) over at 12.6–34.6 s, median 21.6 s
    // --- challenge-on-start --- (round four M3.2, D2) the Challenge look on the start look: ten squares at its speed 700 (before,
    // the page's 30: none of 200). Seeds 1–100 in both worlds, which Node and Chromium play the same
    { look: "daily", run: { btCount: 10, btArena: "box", btHp: 10, btDamage: 1, btShrink: true, btPowerUps: true, arenaNudge: 0.5, ballSpeed: 700, ballRadius: 8 }, sec: 16.5 }, // (22 of 200; 30 s: 0) over at 8.3–26.8 s, median 16.7 s
  ],
  // Neon Flag Raid, which plays the link base (so do the Challenge look and a bare link): two a team, three captures to win.
  // Find raises the clip past its target, and the time limit with it (lib/physics/modes/arenaGames.ts ctfFinderSettings), so
  // the games that end on time end 1.5–2.5 s past any target – the 20 of 80 at 32.0 s that 31.5 s holds at the page's 30 end at
  // 33.0 s at 31.5 (0 of 80). Below the limit no length stands out (15.5 s holds 8 of 80, the games won on captures over at
  // 10.3–62 s with no limit), so the game's typical one, as for the start look: its median 24.8 s
  ctf: [{ look: "neon-flag-raid", run: { ctfPerTeam: 2, ctfScoreToWin: 3, arenaNudge: 0.5, ballSpeed: 400, ballRadius: 8 }, sec: 25 }], // (4 of 80; 30 s: 2)
  // Mode Lab's games (lib/blueprint/catalog.ts), each by its preset with no spec or parameters of the visitor's own (another spec
  // or a moved slider keeps the page's 30): Hatchery, the lab's start look, and Ring Breaker, its card, among them. Measured in
  // Chromium, the page's own engine, which plays some games differently from Node (Colour Conquest's median 11.0 s against
  // 12.4 s); in brackets the runs within ± 0.5 s of 80 in Chromium, then in Node. Last One In since its balls start apart (round
  // four M2.1: 21.5 before, 13 of 80), Wake the Sleepers and Bar Jump (since its balls start apart, round four M2.4) new.
  // Colour Conquest and Tier Climb spread too wide for a length to stand out (none of seeds 1–12 meets them in one world: the
  // walk's listed exceptions)
  blueprint: [
    { look: "link", run: { blPreset: "hatchery", blSpec: "", blParams: "" }, sec: 19 }, // (32, Node 47; 30 s: 0) median 18.8 s
    { look: "card", run: { blPreset: "ringBreaker", blSpec: "", blParams: "" }, sec: 11 }, // (11, 12; 0) median 10.3 s, over at 4.9–30.7 s
    { look: "thin-ice", run: { blPreset: "thinIce", blSpec: "", blParams: "" }, sec: 19 }, // (25, 24; 0) median 19.1 s
    { look: "hot-potato", run: { blPreset: "hotPotato", blSpec: "", blParams: "" }, sec: 18.5 }, // (36, 36; 0) median 18.9 s
    { look: "colour-conquest", run: { blPreset: "conquer", blSpec: "", blParams: "" }, sec: 10 }, // (7, 5; 0) median 11.0 s, over at 4.7–26.4 s; 11 s and 13 s hold 6
    { look: "peg-race", run: { blPreset: "plinkoRace", blSpec: "", blParams: "" }, sec: 10 }, // (33, 33; 0) median 9.9 s
    { look: "lab", run: { blPreset: "growEscape", blSpec: "", blParams: "" }, sec: 18.5 }, // (28, 28; 0) median 16.5 s, over at 7.6–18.7 s
    { look: "lab", run: { blPreset: "tierClimb", blSpec: "", blParams: "" }, sec: 21 }, // (11, 11; 30 s: 4) median 22.2 s, over at 15.3–60 s
    { look: "last-one-in", run: { blPreset: "lastIn", blSpec: "", blParams: "" }, sec: 17 }, // (12, 14; 0) median 18.6 s; 18.5 s holds 11, 19 s 10
    { look: "wake-the-sleepers", run: { blPreset: "sleepers", blSpec: "", blParams: "" }, sec: 15.5 }, // (18, 18; 0) median 15.8 s
    { look: "bar-jump", run: { blPreset: "barJump", blSpec: "", blParams: "" }, sec: 22 }, // (17, 17; 0) median 20.6 s; 18 s holds 17 too, farther from it
  ],
  // --- end find-every-look ---
});
// --- end find-target-follows ---

/**
 * The finder's target (s) for `settings`, the first that applies: (--- find-target-follows --- round two A2b) an exact look –
 * a look of the Looks row whose run it is (`LOOK_FIND_SEC`), then the start look's while the run is the start look's with
 * every field of it (D3 review; a paced mode's start look with fields beyond its pace included) –, then the paced mode's own
 * while its run is at the page's pace, else the page's 30. The exact look comes first: a look's run sets the pace's fields
 * and more, and would otherwise get the pace's target.
 */
export function clipPacingFindSec(settings: Pick<SimulatorSettings, "mode"> & Partial<SimulatorSettings>): number {
  const own = settings as unknown as Record<string, unknown>;
  const runIs = (fields: Partial<SimulatorSettings>) => Object.entries(fields).every(([key, value]) => LOOK_ONLY_FIELDS.has(key) || sameValue(own[key], value));
  // --- find-target-follows --- (round two A2b) an exact look first
  for (const look of LOOK_FIND_SEC[settings.mode] ?? []) if (runIs(look.run)) return look.sec;
  const startLook = clipStartSettings(settings.mode);
  const start = START_FIND_SEC[settings.mode];
  if (start !== undefined && Object.keys(startLook).length > 0 && runIs(startLook)) return start;
  // --- end find-target-follows ---
  const target = PACED_FIND_SEC[settings.mode];
  if (target !== undefined && runIs(clipPacingDefaults(settings.mode))) return target;
  return DEFAULT_FIND_SEC;
}
/**
 * --- find-target-follows --- (round four M1 review) Whether a field of the page's settings has a look's value: a list (a
 * background's colours) by its items, as a link read back or a copy of the settings carries an equal list, never the same one.
 */
function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => item === b[i]);
  return a === b;
}
// --- end finder-target ---

// --- find-target-follows --- (round two A2b)
/** The target the page itself set for the run on it (`clipPacingFindSec()`), with the mode it was set for. */
export interface FindTargetAuto {
  mode: ModeId;
  sec: number;
}

/**
 * Find Simulation's target once the run on the page changes from `prevAuto`'s to `next`'s: the new run's own while the visitor
 * has typed none, the `current` one they typed otherwise – until the mode changes, which starts the new mode on its own target
 * as picking it does (Simulator.tsx changeMode). (A-g1 review) Whether it was typed is the page's to say (`typed`: the slider or
 * the number field moved it), not read from the values: a typed 30 that happens to equal a look's own target is still typed.
 */
export function nextFindTarget(prevAuto: FindTargetAuto, current: number, next: FindTargetAuto, typed: boolean): number {
  if (next.mode !== prevAuto.mode) return next.sec;
  return typed ? current : next.sec;
}

/** (1.21.1) A planned clip put on the page (Make me a clip, the Clip planner's Open): the words it draws, and its own length. */
export interface ClipFindTarget {
  mode: ModeId;
  /** The clip's captions, their texts alone. */
  words: string;
  sec: number;
}

const clipWords = (settings: SimulatorSettings): string => settings.captions.map((caption) => caption.text).join("\n");

/**
 * (1.21.1) The Find target of a planned clip: the seconds its file lasts (`clipSec`, the run's end and its hold), down to
 * the Find slider's 0.5 s and never under its 10 s. A run found at it still ends inside the seconds the clip's own words name
 * ("Can it escape in 25 seconds?" beside a 24.1 s clip: a run of about 24 s, where the look's 30 found one of 30 s).
 */
export function clipFindTarget(settings: SimulatorSettings, clipSec: number): ClipFindTarget {
  return { mode: settings.mode, words: clipWords(settings), sec: Math.max(10, Math.floor(clipSec * 2) / 2) };
}

/**
 * (1.21.1) The page's own Find target for the run on it: the planned clip's while its words are on the page (`clip`,
 * the last one put there; a found run, a changed colour keep them), else the look's (`clipPacingFindSec()`).
 */
export function pageFindSec(settings: SimulatorSettings, clip: ClipFindTarget | null): number {
  const own = !!clip && clip.words !== "" && clip.mode === settings.mode && clip.words === clipWords(settings);
  return own ? clip.sec : clipPacingFindSec(settings);
}
// --- end find-target-follows ---

// --- clip-start --- (review fix B2)
/**
 * The page's start look of a mode whose link base cannot move: what a visitor gets when the page itself starts the mode (a
 * bare studio visit, a mode picked on the page – Simulator.tsx; Reset and the site's own links, lib/studioLooks.ts
 * startSettings and startQuery), on top of `defaultSettings(mode)`. (--- pace-as-look --- round two A3a) A paced mode's start
 * look is its pace (`clipPacingDefaults()`, the switch's default). Never applied to a link: links, presets, project files and
 * share codes are read on `defaultSettings(mode)`, which stays as it was (the crew's role-eval corpus pins Classic's and
 * Accumulation's defaults byte for byte: tests/fixtures/crew; 1.17.0's links of the paced modes replay their runs), so a page
 * in its start look writes these fields into its own link and a shared link replays the run it showed. The bot's plans build
 * on a mode's pace, never on another start look (bot/planner.ts recipeSettings). (--- paced-start-looks --- round two A9: the
 * start looks of Polyrhythm, Race, Paddle Keep-Up and Bullseye are their pace with fields on top, below.)
 *
 * Measured with the seed finder's own engine, seeds 1–50 in the laptop (800 × 450) and phone (450 × 450) worlds:
 *  - classic: the Ring Ladder card's run (gap 1.0 at ball speed 500, the ring sounds, a light shake, the glow, every break
 *    effect) – 87 of 100 runs out by 27 s, none within 5 s, median 17.7 s (the link base: 0 of 100, 82 still running at
 *    60 s), a note per ring and the chord at the way out, so a first visit sees and hears its ending inside the clip.
 *  - accumulation: a 3 s timer, gap 0.35 and ball speed 450 – 76 of 100 runs out by 27 s (the link base: 72), median 17.7 s
 *    (14.3 s), and 8 of 100 out within the first 5 s (14): the first ball's luck with the gap, which only a physics change
 *    removes. (--- aimed-launch --- round two A10a: that change, an option off at the link base – the first ball leaves at least
 *    60 degrees from the gap and its rebounds are turned off it until it freezes –, with ball speed 500 and the card's ring of 4
 *    px. Seeds 1–200 in both worlds, which play it the same: none out before the first freeze at 3 s, 22 of 400 by 5 s (the
 *    earliest 3.4 s), 340 by 27 s, 50 past 30 s, median 13.7 s; before, at speed 450 without the option, 68 out before 3 s
 *    (the earliest 0.37 s, "after 0 frozen balls"), 74 by 5 s, 318 by 27 s, 69 past 30 s, median 13.1 s. The option alone, at
 *    speed 450: none before 3 s but 100 past 30 s; aimed at the launch only, without the turned rebounds, 60 still out before
 *    3 s, on the second or third flight; the card's spikes on top, 62 before 3 s – a spike freezes the first ball in the first
 *    second and the next one leaves as before –, so the start look keeps them off. A-g7 review: the launch forecast like a
 *    rebound and the turns kept within the engine's own 60 degrees of scatter – 0 out before 3 s, 22 by 5 s, 344 by 27 s, 48
 *    past 30 s, median 13.5 s; the second ball aimed too: 16 by 5 s but 71 past 30 s, so it is not.)
 *  - grow (--- grow-fill-clip ---): the fill-and-finish Grow that was built and switched off – the multiply law from 20 % of the
 *    ring at 3 % a bounce (--- review fix (B5) ---: 8 % from 5 % barely moved for a third of the clip; --- weak-start-looks ---
 *    round two A8a: from 15 % at 4 % the ball read 16–26 % for the first 8 s and the first chime, 25 %, came at 6.4–7.8 s), the
 *    run ending at the fill with the completion chord, the colour by size, the contact markers and a pluck a bounce pitched by
 *    size. Seeds 1–100, both worlds (the ring follows the shorter side, so they play the same): full at 17.8–20.8 s on every
 *    seed, median 19.6 s (the link base: not full at 240 s, and from about 85 s a nearly full ball buzzing at about 1,300 sounds
 *    a second); 21 % of the ring at 0.5 s and 31 % at 8 s, the chimes at 3.8–4.5 s (25 %), 13.5–15.7 s and 17.0–19.8 s; about
 *    3 sounds a second, at most 10 in a second on 93 of 100 seeds, 11–12 on the others (the last bounces; from 15 % at 4 %: 95 of
 *    100, 11), never more than 0.82 s without one. (A8a measured the plan's 25 % at 5 %: full at 8.6–9.9 s; and a start of 24 %
 *    or more passes the first chime unheard. 22–24 % at 2.5–3 % filled at 15–20.5 s but crowded 11–13 sounds into a second on 1
 *    to 5 of 12 seeds.) The link base stays: the bot's fill-grow plans and the crew's role-eval corpus run it (their plans read the
 *    mode's defaults, and a recorded eval answers that corpus byte for byte), and so does the gallery's Matrix Growth card.
 *  - multiply (--- multiply-race ---): the race to the limit through the page's own gap of 0.3 (--- review fix (B5) --- its
 *    pacer keeps one ball aimed at the gap and its balls pass through each other; the gap of 0.6 it had before the pacer ends at
 *    10–13 s, and without the pacer the count sat still for 4–8 s) – the start ball out at 0.4 s on every seed, the swarm at its
 *    limit of 200 and the run over at 17.3–24.4 s on 30 of 30 seeds in both worlds, median 19.5 s, the count never still for
 *    more than 1.6 s in the first 10 s, about 5 sounds a second, never more than 0.42 s without one (the link base: the first
 *    escape at a median 18.3 s, 6 balls at 30 s, never an end). The link base stays for the same reason as Grow's: the bot's
 *    count-multiply plans in the crew's corpus run it.
 *  - multipliers (--- weak-start-looks --- round two A8a): the card's run, three balls into ten rows of gates – seeds 1–12, both
 *    worlds: 63–1,253 home on every seed, the first ball home at 2.3–9.0 s, the run over at 12.9–25.9 s; seeds 1–100: over by
 *    27 s on 190 of 200, median 18.0 s (the link base, one ball into eight rows: 1–1,077 home, 6 or fewer on 4 of 12 seeds, one
 *    ball home at 6.7 s on seed 3). The link base, the bot's plans and the fingerprint keep one ball.
 *  - powerLayers (--- weak-start-looks --- round two A8a): the card's run, a stack of 400 layers – nine hits in 10.8 s on every
 *    seed, the rule pills and the sound badge on (the link base's 120 layers: seven hits in 8.8 s). The length is planned at the
 *    start, so no seed plays longer.
 *  - doublePendulum: no start look (--- weak-start-looks --- round two A8b measured the chaos fan as one; the A-g6 review left it
 *    out): the page plays the harp that the mode's name, words, card picture and first settings name, and the fan's panel hides
 *    the harp's arms, pendulums and spar. Measured for when its words and picture follow: the preset 200 pendulums, a hair apart,
 *    with a 15 s forward run is one 30 s palindrome loop; seeds 1–200 split within the forward run on 192 (the other 8 swing out
 *    and back as one line), by 8 s on 171, median 5.5 s, under 3 s on 3; it opens on one thin line (first motion at 6 s, the
 *    harp's at 0.5 s). The harp's ending (TIME! over a still rig, the final review's m2-13) gets its end sting and flash in lane B
 *    (B5a, B9b). (--- dp-three-start --- round four M1.3, D5: the harp's start look since, three pendulums with 2.5 s trails –
 *    `DOUBLE_PENDULUM_START`, below.)
 *  - box (--- box-finale --- Lane E, E4): the square box that fills the export's square (the tall 0.56 box covered 56 % of its
 *    width, a shape 6 %; square, every shape is 1.8× as big, and ball size 11 makes it 2.5×), the speeds at 4:5:6 (the last
 *    shape alone for about 5 s, at 3:4:5 for 7) and ball speed 575, with the corner finale – seeds 1–12, both worlds (the box
 *    follows the shorter side): 0 at a corner and the chord by 27 s on 24 of 24, median 23.1 s (18.1–24.7 s), never more than
 *    1.4 s without a sound (the square box at the link base's pace: 0 of 24, a median 38.7 s; the link base itself: 14 of 24,
 *    22.0–30.8 s). The link base stays: every shared link and the gallery's Countdown Squares keep the box they were made in.
 *  - glass (--- glass-real --- Lane E, E4): the leading camera (the next panes in view) and gravity 500 – the same four stages
 *    and panes, the hops 1.3× as quick – HOME and its
 *    celebration over by 27 s on 24 of 24 (seeds 1–12, both worlds), median 23.6 s (19.8–25.5 s), never more than 0.7 s without a
 *    sound (the link base: 4 of 24, a median 29.6 s, 26.3–32.7 s, HOME cut off on 7). The link base stays: the crew's
 *    role-eval corpus plays Glass Smash at it.
 *  - waveTank (--- wave-chapters ---): the clip opens on the double slit's stripes and climbs to the grating's beams – 2 gaps
 *    for 13 s, 1 gap for 8 s, 7 gaps for 9 s, the first section wrapping 5 s across the loop point, the gaps 2.5 wavelengths
 *    apart (all seven still inside the tank). The loop stays 30 s, so a 30 s clip is one whole loop: the 2-gap fan from the
 *    first frame (5 s of it already behind the wall; its stripes reach the front edge's pillars within a second), the single
 *    gap's even spread from 8 s, the grating's beams and the bells' chords from 16 s to 25 s, and the stripes forming again
 *    into the seam. (The link base: 1 gap for the first 5 s, the beams at 15–25 s, then 1 gap again; its links and the Seven
 *    Gaps card keep it.) The water has no randomness, so every seed plays this run. (--- weak-start-looks --- round two A8a
 *    ended the clip on the beams, "2@12, 1@5, 7@13" without the wrap, and the A-g6 review took it back: a seamless loop's first
 *    frame follows its last, so its first 4.5 s showed the grating's beams under "2 gaps" and the double slit's title, in the
 *    hook. Every section change leaves the label over the last section's water for about 4.5 s, the time a wave takes to cross
 *    the tank; the wrap puts those seconds at the clip's end instead, under the same title. A climax across the seam, "7@3,
 *    2@11, 1@5, 7@11", opens on the beams under "7 gaps" and the double slit's title.)
 *  - beatMachine (--- beat-machine-tunes ---): the marble xylophone plays Ode to Joy (its first period, 32 beats at 100 BPM, on
 *    five bars tuned to its notes) with the note counter on, and every loop ends on the tune's chord over its bass with its
 *    name on the end banner: a loop of 34 beats, 20.4 s, so a 30 s clip is one whole loop that ends 2.4 s after the chord –
 *    the same on every seed (a tune draws no random number). A drop of 20 % instead of 28 % makes the machine's box less tall,
 *    so the five bars fill the square's width: the marbles 7.1 px in radius in the page's 450 px square (the link base's ten
 *    bars: 4.7 px). (The link base: a seeded original phrase over 10 pentatonic bars, 19.2 s, no chord; its links, the bot's
 *    no-tube-conflict plans and the Marble Xylophone card keep it, and so does the fingerprint.)
 *  - illusion (--- illusion-stage ---): the eight lines build the trick and reveal it – (D2 review) two balls across the hidden
 *    circle from the first frame, the next two at 0.5 and 1.5 s, then a ball every second on its rim touch with its note, in
 *    opposite pairs (the dim tracks of the others waiting, their slots a faint ghost of it and a bright dot on the rim), all eight
 *    by 6.25 s, the straight lines alone to 10 s, the tracks fading into the reveal at 12 s (a riser and a breath of three silent
 *    touches, then a ding, a held chord, the balls' notes rolled up and a flash as the rolling circle and its rainbow octagon come
 *    in), the end at 16.0 s under IT WAS A CIRCLE! (four cycles of 4 s; five left 6 s without a new event between the last join and
 *    the fade): the same on every seed (the seed picks only the way the circle rolls), a sound every 0.25 s but the breath. (The link base:
 *    eight balls on their lines from the first frame, a 4 s loop that never ends and never shows the circle; its links, the
 *    bot's reveal plans and the Hidden Heart card keep it, and so does the fingerprint.)
 *  - collide (--- collide-pour ---): a jar with a story – the 300 orbs drop together from a rainbow grid and squash on landing,
 *    break into chaos, pass through each other at 10 s (ANTI-COLLISION), and at 14 s the jar opens at the bottom: the opening
 *    widens from the smallest orb's width, so the small ones pour out first and the biggest last, a faint count of the orbs
 *    left, a pluck for every handful out, and EMPTY! with the completion chord. (D2 review) The pouring jar sits smaller at the
 *    square's top, so the pour is seen: a stream through the opening onto a catch floor, where the orbs heap up, the small ones
 *    at the bottom and the biggest on top; the last tenth drops together. The notes play on a 16th-note grid, swelling with the
 *    motion. Seeds 1–12 in the laptop (800 × 450) and phone (450 × 450) worlds: empty at 18.8–19.9 s on all 24 runs, median
 *    19.5 s, about 200 orbs still in at 16 s and 26–28 at 18 s, the first tenth out about half the size of the last tenth
 *    (0.42–0.58), about 24 sounds a second (the link base: 720), never more than 0.13 s without one. (The link
 *    base: a jar of orbs bouncing forever; its links, the bot's on-the-beat plans, timed by their own anti-collision second,
 *    and the fingerprint keep it.)
 *  - lines (--- string-art ---): rainbow string art that finishes – Rainbow Lines, ball speed 700 and Strings to Finish at 64: every
 *    bounce a note of the ring's circular keyboard, each bounce point tied to the next (the art) and to the ball (the fan), and at
 *    the 64th string the finished picture flashes with the completion chord under STRING ART!. Seeds 1–12, both worlds (the ring
 *    follows the shorter side): finished at 21.6–24.7 s on 24 of 24, median 23.4 s, about 2.8 notes a second, never 0.7 s without
 *    one (the link base: white strings that never end, 1.6 blips a second, up to 2.3 s without one).
 *  - paint (--- paint-full ---): the full canvas inside the clip – a ball of 12 at speed 600 with Guide to the Gaps (each rebound
 *    turned up to 30° toward the biggest patch under 97 % painted, a brush 1.3 × the ball): full at 16.9–25.0 s on 24 of 24, median
 *    19.7 s, with a chime at each quarter and the chord at the full canvas (the link base: 80 % at 30 s, full in 73–118 s; ball 12
 *    and speed 600 alone: 93 % at 30 s, full on none by 27 s).
 *  - portal (--- portal-options --- D3 review; round three M3.1): five pairs of portals that hold the link base's four jumps each,
 *    the ball at speed 600 – seeds 1–600 in the phone's world (the laptop's plays every seed the same: the ring follows the shorter
 *    side; Chromium plays every one of them as Node does): out by 27 s on 581 of 600 and by 30 s on 593, median 15.95 s, 449 of
 *    them between 12 and 27 s, 21 under 8 s, the first jump at a median 0.72 s, 13 jumps a run, 3.4 sounds a second and never
 *    more than 0.83 s without one. (Before, five pairs of three jumps at the page's speed 400: 527 of 600 by 27 s and 551 by 30 s,
 *    median 18.6 s, the longest run 44.9 s, 2.2 sounds a second, up to 2.5 s without one. The link base, three pairs of four at
 *    speed 400: 213 of 600 by 27 s, median 31.5 s, 14 still in at 60 s. D3 review, seeds 1–60: five pairs of four at speed 400,
 *    the audit's, 80 of 120 by 27 s. Not taken: eight pairs of four at speed 600, 199 of 200 by 27 s, put sixteen mouths on five
 *    colours, so twins could no longer be told apart by colour.) A start look, a card and a gallery look only: the link base and
 *    the fingerprint keep three pairs of four at speed 400, and Jumps per Portal stays at the link base's four, so the start look's
 *    link writes no `ptu`.
 *  - conveyor (--- conveyor-count --- Lane E, E6): a ball every 2 s instead of 3, so ALL OUT! lands inside the clip – seeds 1–24
 *    in the laptop world: the run over at 20.5–28.0 s, median 23.9 s, on all 24 (the link base: 28.1–35.0 s, median 31.6 s, 16 of
 *    24 past 29.5 s, where the clip cut the banner). The link base, its links, the bot's plans and the fingerprint keep the 3 s.
 *  - ctf (--- ctf-flag-run --- Lane E, E6): three squares a side at ball speed 600 – a fuller field, more chases, and fewer games
 *    on the clock: seeds 1–40, the same in the laptop and the phone worlds, 9 of 40 end on TIME! (the link base's two a side at
 *    400: 14), median 20.5 s (24.8 s). Three a side at 400 ran into each other more and scored less: 15 of 24 on the clock. The
 *    link base, its links, the bot's plans and the fingerprint keep two a side.
 *
 * --- paced-start-looks --- (round two A9) Four paced modes start in their pace with more on top (`{ ...clipPacingDefaults(mode),
 * … }`): the pace itself stays as it is, since the bot's plans and the templates' words build on it (bot/planner.ts
 * recipeSettings) and a bare link plays the link base. Seeds 1–40 in the page's two worlds (800 × 450 and 450 × 450, which play
 * Paddle Keep-Up and Bullseye the same; Race's races differ between them), through the finder's engine:
 *  - polyrhythm: the arcs, the voices fanned along their chords as the card shows them (the rings: dots of about 4 px on
 *    hair-thin hoops). Draw only: the same sound events and IN PHASE! at 24.0 s on every seed. The IN PHASE! banner sits below
 *    the circle on the arcs too (lane B, B1).
 *  - race: the track alone, the live standings and the mini-map off, as the card has them (the standings took the left 40 % of
 *    the square, their rows printed over each other mid-swap). Draw only: the same race, the same ends and sounds on seeds 1–12
 *    in each world.
 *  - paddle: a controller of skill 0.85 (the mode's own 0.7) – 39 of 40 runs win at 20 catches, 14 of them after a miss or two,
 *    one GAME OVER (seed 24, at 17 catches); every run over at 24.5–29.0 s, median 25.4 s (skill 0.7: 27 wins of 40, GAME OVER
 *    on 5 of seeds 1–12, from 10.6 s; 0.8: 37 wins, the last run at 29.02 s; 0.9: 40 of 40, no GAME OVER left).
 *  - bullseye: a shot every 1.4 s (the mode's own 2.2 s) – the last shot in the bull on 80 of 80 runs, the run over at
 *    16.8–19.4 s, median 17.6 s (2.2 s: 23.7–26.5 s, median 24.7 s); about 2.1 sounds a second instead of 1.5, the next ball
 *    launched before the last one lands (a flight of about 2.2 s). (1.5 s: over at 17.7–20.2 s; 1.2 s: 15.0–17.8 s.)
 *
 * --- steady-verdict --- (round two A10b) String Battle starts with the card's clip limit of 25 s and (round two Z1c) the steady
 * verdict on (`sbSteady`, link key `sbv`: an option off at the link base, since 1.17.0's clip-limit links name one step's leader).
 * Seeds 1–100 in both worlds, which play it the same, through the finder's engine:
 *  - the web style the page opens on: every battle over by 25.0 s, median 25.0 s – 108 of 200 judged at the limit, the others
 *    knocked out from 6.8 s (the link base: 74 past 30 s, the clip cut before the winner, and 92 past 27 s; the longest 88.4 s).
 *    Without the steady verdict the limit crowns the survivor with the most live threads, then kills, then bounces: a tie on 2
 *    of 200, and the crown changed within the last 0.5 s on 18 (a thread cut or anchored; seed 8 of 1–12). With it (round two
 *    Z1c: the web and neon styles average the live threads over the circle's SC_STEADY_MS) the same runs to the frame, no tie,
 *    the crown changing in the last 0.5 s on 2 (seed 8 in both worlds, two averages crossing), and on 2 the HUD's THREADS
 *    column shows another ball one thread ahead of the crowned one at the verdict (seed 66: 5 against 6; averages 4.64 and
 *    4.59). Seeds 1–12 crown another ball on 3 (seeds 5, 10 and 12).
 *  - the circle style (the card): every battle over at 22.8–25.0 s; the steady verdict leaves the crown changing in the last
 *    0.5 s on 40 of 200 (one step's leader: 99), and its banner and strip read the frozen rim the arcs show (A-g7 review: they
 *    read the average, 10 points or more apart from the arcs on 113 of 200 runs; Z1c: 0).
 *
 * --- battle-in-clip --- (round three M1.2) Square Battle Royale starts on the card's twelve squares at ball speed 700, with the
 * link base's 10 HP: one first visit in six had no winner inside the clip. Through the finder's engine, seeds 1–200 in both
 * worlds, which play it the same (and the same seed for seed in Chromium: seeds 1–1,000): the link base, eight squares at speed
 * 400, crowns its winner by 27 s on 140 runs and runs past 30 s on 34 (median 24.2 s, the longest 39.1 s); the card's twelve at
 * speed 400 on 122 and 41. Picked by a rule over a grid – twelve squares, 7 to 10 HP, ball speed 600, 650 and 700: at least 95 %
 * of the runs over by 27 s (the winner's banner holds inside the clip), at most 1 % past 30 s, then the fewest under 10 s, then
 * the median nearest 18 s. Seeds 1–200 leave 9 HP at 650 (194 by 27 s, 2 past 30 s, 5 under 10 s) and 10 HP at 700 (195, 0, 6)
 * one run apart, so the grid ran on seeds 1–1,000 too: 9 HP at 650 breaks the rule there (959 by 27 s, 11 past 30 s), and of the
 * seven rows that hold, 10 HP at 700 has the fewest runs under 10 s – 966 over by 27 s, 6 past 30 s (the longest 37.4 s), 29
 * under 10 s (the shortest 6.8 s; 9 HP at 700: 46, 8 HP at 650: 79, 7 HP at 600: 70), median 17.4 s. Seeds 1–40: the first KO at
 * a median 2.9 s (the link base 6.3 s, the card at speed 400 4.5 s), 16 sounds a second (8 and 11; the mode's budget of eight a
 * frame stays). The link base, its links, the Challenge look and Circle Royale keep speed 400 (Circle Royale: 13 of 200 runs
 * past 30 s, and under 10 s on 61 of 200 at the audit's 7 HP and speed 600, so it waits for a rule of its own).
 *
 * --- colour-sort-payoff --- (round three M2.2) Colour Sort starts on 50 balls a colour, size 8 (a radius of 2.5 world px against
 * 1.41: about 4 CSS px across on a phone, 2 before), at ball speed 340 through gates of 55°: its first visit sorted once a clip,
 * at about 15 s, and waited half of it for the last stragglers. Through the finder's engine, seeds 1–60 in both worlds: the first
 * sort at a median 6.6 s (800 × 450) and 7.1 s (450 × 450), 4.9–13.1 s, and 2 to 4 sorts in 30 s (3 on 87 of 120 runs); the link
 * base's first sort at a median 15.3 and 15.2 s, one sort in 30 s on 97 of 120. Chromium plays other runs of it on every seed, the
 * link base's too, with the same spread: a median 7.1 s in both worlds, 2 to 4 sorts (3 on 85 of 120), the link base one sort on
 * 102 of 120. A loop, so Find keeps the page's 30. The link base, its links, the gallery's Colour Bullseye and the bot's templates
 * keep the mode's own 90 balls a colour.
 *
 * --- focus-shot-full-table --- (round three M2.2) Focus Shot starts on a fresh volley at every pass (`efReset` "every"), the
 * paths drawn and a transit of 3 s: its first visit's swarm narrowed onto the long axis pass by pass, so from about 9 s the table
 * held a cluster and a few strays until the refire at 16 s. The motion is analytic, so seeds 1–12 in both worlds, in Node and in
 * Chromium, play it the same: a convergence every 3 s (ten in 30 s, the last on the clip's last frame; the link base seven, every
 * 4 s), eleven volleys (two), and the whole volley's width on every pass – a lateral spread of 145 world px on all ten, where the
 * link base's runs 145, 144, 113 and 29 px and back. Sounds: 15.3 events a second against 6.6 (no level changed), and the groove
 * bed at 8 · 60 / T BPM plays 160 against 120. A loop, so Find keeps the page's 30. The link base, its links, the gallery's Comet
 * Volley and the bot's templates keep the refire every four passes of 4 s.
 *
 * --- brick-smash-start-look --- (round three M2.2) Brick Smash starts on six balls of size 7 (a radius of 2.85 world px against
 * 2.04) that add a ball every 3rd break, with no gold capsules: its first visit chipped 4 % of the emblem in 4 s and a third in 10 s,
 * and cleared it at about 20 s. Through the finder's engine, seeds 1–24 in both worlds, which play it the same (and Chromium run for
 * run): 15 % gone at 4 s and 83 % at 10 s (medians), the emblem cleared at a median 12.6 s (8.9–15.5 s) with 306 balls, rebuilt on
 * the seam and cleared again inside 30 s on 9 of 24; the link base 3.8 % and 31.7 %, cleared at a median 20.2 s (16.6–23.2 s) with
 * 228 balls, once a clip. Sounds: 46 events a second against 28.6 (no level changed). The phone page at 4× CPU throttle: 46–51 fps
 * in the slowest stretch, about 300 balls before a clear, against the link base's 52–57. A loop, so Find keeps the page's 30. The
 * link base, its links, the gallery's Emblem Smash and the bot's templates keep the mode's own three balls.
 *
 * --- loop-whole-cycles --- (round four M1.4) Three loop start looks record whole cycles, not repeats. With Export whole loops (on
 * by default) a recording ends on the seam that closes its last whole cycle, and a seam is the run's first frame again, so the
 * page's 30 s clip held the same loop several times – Focus Shot five passes of 6 s, Chord Stars two loops of 15 s, Colour Sort two
 * or three sorts –, while the platform's own replay loops a seamless clip anyway. Their clip is now one or two whole cycles: Focus
 * Shot 12 s (two passes) and Chord Stars 16 s (one loop), whose seams are analytic – every 6.0 and 15.0 s on every seed in both
 * worlds, in Node and in Chromium, the cut on the seam at 12.0 and 15.0 s. (Chord Stars' clip is a second past its loop: a clip of
 * exactly 15 s ends at its set length on the seam's own frame, which the cut is never shown – the fast export, seed 1, counted no
 * loop – and the live recorder ends it on the wall clock, a frame either side of the seam; Focus Shot's first seam at 6 s already
 * lets its cut run on to the one at 12 s.) Colour Sort's cycle is its sort, the 0.5 s hold and the
 * 2.8 s remix, so its length is the run's: seeds 1–200 in both worlds, the first seam (on the recording's clock) at 8.17–16.43 s
 * through the finder's engine (medians 10.4 and 10.2 s) and at 8.02–16.5 s in Chromium, which plays other runs (medians 10.5 and
 * 10.4 s). A clip of 13 s, about seed 1's 12.73 s in the phone world, would end 26 of those 400 runs and 27 of the 400 in Chromium
 * before their seam, mid-sort; 17 s ends all 800 on a seam, after one cycle on 784 and two on the 16 whose cycle is 8.5 s or
 * shorter (30 s: one on 6, two on 504, three on 290). The clip length is no field these engines read, so the runs, their links,
 * Find (the page's 30) and the fingerprints stay; a link keeps the length it carries.
 */
export function clipStartSettings(mode: ModeId): Partial<SimulatorSettings> {
  switch (mode) {
    case "classic":
      return CLASSIC_START;
    case "accumulation":
      return ACCUMULATION_START;
    case "grow":
      return GROW_START; // --- grow-fill-clip ---
    case "multiply":
      return MULTIPLY_START; // --- multiply-race ---
    // --- weak-start-looks --- (round two A8a)
    case "multipliers":
      return MULTIPLIERS_START;
    case "powerLayers":
      return POWER_LAYERS_START;
    // --- end weak-start-looks ---
    case "box":
      return BOX_START; // --- box-finale ---
    case "glass":
      return GLASS_START; // --- glass-real ---
    // --- finales-in-clip --- (B6)
    case "hoops":
      return HOOPS_START;
    case "drawingMachine":
      return DRAWING_MACHINE_START;
    // --- end finales-in-clip ---
    case "waveTank":
      return WAVE_TANK_START; // --- wave-chapters ---
    case "beatMachine":
      return BEAT_MACHINE_START; // --- beat-machine-tunes ---
    case "illusion":
      return ILLUSION_START; // --- illusion-stage ---
    case "collide":
      return COLLIDE_START; // --- collide-pour ---
    case "lines":
      return LINES_START; // --- string-art ---
    case "paint":
      return PAINT_START; // --- paint-full ---
    case "portal":
      return PORTAL_START; // --- portal-options ---
    case "conveyor":
      return CONVEYOR_START; // --- conveyor-count ---
    case "ctf":
      return CTF_START; // --- ctf-flag-run ---
    // --- paced-start-looks --- (round two A9) four paced modes start in their pace and more: the pace stays the bot's recipe base
    case "polyrhythm":
      return POLYRHYTHM_START;
    case "race":
      return RACE_START;
    case "paddle":
      return PADDLE_START;
    case "bullseye":
      return BULLSEYE_START;
    // --- end paced-start-looks ---
    case "stringBattle":
      return STRING_BATTLE_START; // --- steady-verdict --- (round two A10b)
    case "battle":
      return BATTLE_START; // --- battle-in-clip --- (round three M1.2)
    case "colourSort":
      return COLOUR_SORT_START; // --- colour-sort-payoff --- (round three M2.2)
    case "ellipseFoci":
      return ELLIPSE_FOCI_START; // --- focus-shot-full-table --- (round three M2.2)
    case "brickRebuild":
      return BRICK_REBUILD_START; // --- brick-smash-start-look --- (round three M2.2)
    case "maze":
      return MAZE_START; // --- maze-own-trails --- (round four M1.2, D12)
    case "doublePendulum":
      return DOUBLE_PENDULUM_START; // --- dp-three-start --- (round four M1.3, D5)
    case "starChords":
      return STAR_CHORDS_START; // --- loop-whole-cycles --- (round four M1.4)
    case "fightLeague":
      return FIGHT_LEAGUE_START; // --- heavy-rules ---
    default:
      return clipPacingDefaults(mode); // --- pace-as-look --- (round two A3a) a paced mode's pace is its start look; the link base keeps the mode's own values
  }
}
/**
 * --- heavy-rules --- Fight League's start look: Thor against Loki under the heavy rules (fightLeagueRules2.ts), with the struck
 * sounds, 140 health and larger bodies. The last blow at 9.2–17.1 s on every one of 80 runs (seeds 1–40 in both worlds), median
 * 13.5 s, and the clip ends 2.0 s after it (the link base's classic rules: 10.5–19.1 s, median 16.2 s). The link base stays on the
 * classic rules, so every shared link, preset and project file, and the bot's own fights (lib/bot/fightRecipes.ts), play the
 * fight they played. The pairing, one fight of two, is the link base's own, so it is not repeated here.
 */
const FIGHT_LEAGUE_START: Partial<SimulatorSettings> = Object.freeze({
  flRules: "heavy" as const,
  flSound: "struck" as const,
  flHp: 140,
  ballRadius: 12,
  flOdds: false,
});
/** --- conveyor-count --- (Lane E, E6) Conveyor Belt's start look: a ball every 2 s, so ALL OUT! lands inside the 30 s clip. */
const CONVEYOR_START: Partial<SimulatorSettings> = Object.freeze({ cvInterval: 2 } as const);
/** --- ctf-flag-run --- (Lane E, E6) Capture the Flag's start look: three squares a side at ball speed 600. */
const CTF_START: Partial<SimulatorSettings> = Object.freeze({ ctfPerTeam: 3, ballSpeed: 600 } as const);
const CLASSIC_START: Partial<SimulatorSettings> = Object.freeze({ gapSize: 1, ballSpeed: 500, screenShake: 0.3, showGlow: true, wallBreakStyle: "all", ringSound: true } as const);
const ACCUMULATION_START: Partial<SimulatorSettings> = Object.freeze({ accumulationTime: 3, gapSize: 0.35, ballSpeed: 500, showGlow: true, wallThickness: 4, accumulationAim: true /* --- aimed-launch --- (round two A10a) */ } as const);
/**
 * --- grow-fill-clip --- Grow's start look: the multiply law, the run ending at the fill, colour and pitch by size, the markers.
 * (--- review fix (B5) --- the ball starts at 15 % of the ring and grows 4 % a bounce, so the first seconds already move: 8 % from
 * the law's 5 % start read 5–11 % for the first 6 s and did all its visible growing in the last 3. --- weak-start-looks --- round
 * two A8a: from 20 % at 3 %, a bigger ball from the first frame and the first chime by 4.5 s instead of 7.8 s, full as before.)
 */
const GROW_START: Partial<SimulatorSettings> = Object.freeze({ growLaw: "multiply", growStep: 3, growStart: 20, growOnFill: "finish", growHue: true, growMarkers: true, growPitch: true } as const);
/** --- multiply-race --- Multiply's start look: the race to the limit (through the page's gap of 0.3: --- review fix (B5) ---). */
const MULTIPLY_START: Partial<SimulatorSettings> = Object.freeze({ multiplyRace: true } as const);
// --- weak-start-looks --- (round two A8a)
/** The multipliers board's start look: the card's run, three balls into ten rows of gates (63–1,253 home on seeds 1–12). */
const MULTIPLIERS_START: Partial<SimulatorSettings> = Object.freeze({ mpStartBalls: 3, mpRows: 10 } as const);
/** Power Layers' start look: the card's run, a stack of 400 layers – nine hits in 10.8 s on every seed (120 layers: seven in 8.8 s). */
const POWER_LAYERS_START: Partial<SimulatorSettings> = Object.freeze({ plLayers: 400 } as const);
// --- end weak-start-looks ---
/** --- box-finale --- Bouncing Shapes' start look: the square box, bigger shapes, the speeds at 4:5:6 and ball speed 575 (the finale by 27 s). */
const BOX_START: Partial<SimulatorSettings> = Object.freeze({ boxAspect: 1, boxSpeedRatio: "4:5:6", ballSpeed: 575, ballRadius: 11 } as const);
/** --- glass-real --- Glass Smash's start look: the leading camera, and gravity 500 so the smash reaches HOME inside the clip. */
const GLASS_START: Partial<SimulatorSettings> = Object.freeze({ glassLead: true, gravity: 500 } as const);
// --- finales-in-clip --- (B6; the crew's corpus runs both modes' link bases, so the page's start look carries them)
/**
 * Spinning Hoops' start look: the look its presets put on the page – the navy page, the rainbow hoops and the loop HUD's title
 * and live counter – and a spin that starts at 0.5 turns a second: the first bead up at 4 s, all eight by 19 s, back down by
 * 29 s (the link base, 0.13: nothing for 11 s, 5 sounds in the first 11, a clip without a word). (--- weak-start-looks --- round
 * two A8b: the clip ends on all eight up – final review modes-missed-21: the return wound them down to 6 at 26 s and 0 at 29 s,
 * the clip ending where it began. A spin from 0.56 turns a second, just under the outer hoop's critical 0.58, up over 24 s and
 * held 6 s at the top, without the return, the groove bed on: seeds 1–12 in both worlds (the hoops follow the shorter side, their
 * physics is in metres), the first bead up and the bed in at 1.3–1.5 s, all eight in strict size order by 21.4 s with the chord,
 * eight of eight up from there to the run's end at 30.0 s, a fixed length on every seed – the page's 30 s clip –, never more than
 * 1.5 s without a sound. From 0.5 over 20.5 s and a 9.5 s hold, all up by 18.5 s and 11.5 s held; from 0.5 over 24 s, the first
 * bead not before 4.1 s.)
 * --- hoops-payoff-end --- (round four M1.3) The clip ends on its payoff: the last 8.6 s brought nothing new (round four's audit,
 * modesB-hoops-dead-tail: 8 of 8 up from 21.4 s, then the same picture spinning to 30.0 s). The same spin from 0.56 up over
 * 18 s and held 1 s: seeds 1–12 in both worlds, the first bead up and the bed in at 0.95–1.32 s, all eight in strict size order
 * at 16.07–16.10 s with the held chord (hoops.ts lift(): the payoff, no new sound), eight of eight up from there to the run's end
 * at 19.0 s on every seed, never more than 1.3 s without a sound – the same sound kinds, 16 chimes instead of 26. (A sting at the
 * end would be cut after 0.5 s: the export stops half a second after the finish.) Its Find target is that length
 * (`LOOK_FIND_SEC`, by the ramp, the hold and no return: M1 review).
 */
const HOOPS_START: Partial<SimulatorSettings> = Object.freeze({ ...HOOPS_LOOK, backgroundColors: [...HOOPS_LOOK.backgroundColors], hpOmegaStart: 0.56, hpRamp: 18, hpHold: 1, hpReturn: false, hpBed: true });
/**
 * Drawing Machines' start look: Earth and Venus on their dark sky – the five-petal rose and its star drawn in 14 s, with its chord
 * bed and plucks (the link base, the harmonograph: one pale figure in 22.5 s over a drone, then the same one again).
 */
const DRAWING_MACHINE_START: Partial<SimulatorSettings> = Object.freeze({ dmMachine: "orbits" as const, ...drawingMachineLook("orbits") });
// --- end finales-in-clip ---
/** --- wave-chapters --- The Wave Tank's start look: stripes first, the beams last (one whole 30 s loop a clip). */
const WAVE_TANK_START: Partial<SimulatorSettings> = Object.freeze({ wtGaps: "2@13, 1@8, 7@9", wtWrap: 5, wtSpacing: 2.5 } as const);
/** --- beat-machine-tunes --- Beat Machines' start look: Ode to Joy on the marble xylophone, the note counter on, a shorter drop. */
const BEAT_MACHINE_START: Partial<SimulatorSettings> = Object.freeze({ bmSource: "tune", bmTune: "ode", bmCounter: true, bmDrop: 20 } as const);
/** --- illusion-stage --- The Circle Illusion's start look: the lines' staged build, revealed at 12 s, over at 16 s (D2 review: 4 cycles). */
const ILLUSION_START: Partial<SimulatorSettings> = Object.freeze({ ilStage: true, ilCycles: 4 } as const);
/** --- collide-pour --- Collision Playground's start look: the sync drop, squishy orbs, ANTI-COLLISION at 10 s, the jar pouring out from 14 s, notes on the beat. */
const COLLIDE_START: Partial<SimulatorSettings> = Object.freeze({ cpSyncStart: true, cpSquishy: true, cpAntiCollisionAt: 10, cpPourAt: 14, cpPulse: true } as const);
/** --- string-art --- Lines' start look: rainbow strings, ball speed 700, the art finished after 64 strings (about 23 s). */
const LINES_START: Partial<SimulatorSettings> = Object.freeze({ rainbowLines: true, ballSpeed: 700, lnStrings: 64 } as const);
/** --- paint-full --- Paint's start look: a ball of 12 at speed 600 with Guide to the Gaps (the full canvas in about 24 s). */
const PAINT_START: Partial<SimulatorSettings> = Object.freeze({ ballRadius: 12, ballSpeed: 600, paintGuide: true } as const);
/**
 * --- portal-options --- (D3 review) Portal's start look: five pairs of portals (round three M3.1: that hold the link base's four
 * jumps each, the ball at speed 600 – out by 27 s on 581 of 600 seeds, median 16.0 s; five pairs of three at speed 400: 527 of 600,
 * median 18.6 s, the longest 44.9 s).
 */
const PORTAL_START: Partial<SimulatorSettings> = Object.freeze({ ptCount: 5, ballSpeed: 600 } as const);
// --- paced-start-looks --- (round two A9) each the mode's pace (`clipPacingDefaults()`, never changed here) with fields on top
/** Metronomes & Polyrhythms' start look: the pace's 24 s cycle on the arcs, the voices fanned along their chords (the card's look). */
const POLYRHYTHM_START: Partial<SimulatorSettings> = Object.freeze({ ...clipPacingDefaults("polyrhythm"), prLayout: "arcs" } as const);
/** Race's start look: the pace's 6 screens with the track alone, the live standings and the mini-map off (the card's look). */
const RACE_START: Partial<SimulatorSettings> = Object.freeze({ ...clipPacingDefaults("race"), rcStandings: false, rcMiniMap: false });
/** Paddle Keep-Up's start look: the pace's goal of 20 catches with a controller of skill 0.85, so most first visits end on the win. */
const PADDLE_START: Partial<SimulatorSettings> = Object.freeze({ ...clipPacingDefaults("paddle"), pdSkill: 0.85 });
/** Bullseye's start look: the pace's ten shots, the last one in the bull, a shot every 1.4 s (the mode's own 2.2 s). */
const BULLSEYE_START: Partial<SimulatorSettings> = Object.freeze({ ...clipPacingDefaults("bullseye"), byInterval: 1.4 });
// --- end paced-start-looks ---
/**
 * --- steady-verdict --- (round two A10b) String Battle's start look: the battle judged at a clip limit of 25 s, so its winner and
 * banner land inside the clip, by the steady verdict (round two Z1c: the A-g7 review took it off, for it played nothing in the web
 * style the page opens on; the web style averages its live threads now). (--- string-battle-first-look --- round four M1.1, D4:
 * without the FLASHING LIGHTS badge – a look, not the run: the same battles, seeds 1–3 in tests/clipPacing.test.ts; links and
 * presets with sbb=1, and the link base, keep it.)
 */
const STRING_BATTLE_START: Partial<SimulatorSettings> = Object.freeze({ sbDuration: 25, sbSteady: true, sbBadge: false } as const);
/**
 * --- battle-in-clip --- (round three M1.2) Square Battle Royale's start look: the card's twelve squares at ball speed 700, with
 * the link base's 10 HP, so the last square stands inside the clip (966 of 1,000 runs over by 27 s; the link base 674).
 */
const BATTLE_START: Partial<SimulatorSettings> = Object.freeze({ btCount: 12, ballSpeed: 700 } as const);
/**
 * --- colour-sort-payoff --- (round three M2.2) Colour Sort's start look: 50 balls a colour (200), nearly twice as wide (size 8
 * against 4.5), at ball speed 340 through gates of 55°, so the bullseye sorts and mixes again two to four times a clip instead
 * of once at about 15.6 s. (--- loop-whole-cycles --- round four M1.4: a clip of 17 s, so a recording with Export whole loops is
 * one sort, its hold and its remix, cut on the seam at 8.0–16.5 s – two on a cycle of 8.5 s or less –, where the page's 30 s held
 * the same cycle two or three times.)
 */
const COLOUR_SORT_START: Partial<SimulatorSettings> = Object.freeze({ csGateWidth: 55, csPerColour: 50, csSize: 8, csSpeed: 340, recordingDuration: 17 } as const);
/**
 * --- focus-shot-full-table --- (round three M2.2) Focus Shot's start look: a fresh volley at every pass, the paths drawn, a transit
 * of 3 s, so the table is full on every pass and the volley meets ten times a clip (the link base: seven, a cluster from about 9 s).
 * (--- loop-whole-cycles --- round four M1.4: a clip of 12 s, two passes of its 6 s loop, where the page's 30 s held five.)
 */
const ELLIPSE_FOCI_START: Partial<SimulatorSettings> = Object.freeze({ efReset: "every", efPaths: true, efTransit: 3, recordingDuration: 12 } as const);
/**
 * --- brick-smash-start-look --- (round three M2.2) Brick Smash's start look: six balls, a ball more every 3rd break and balls of
 * size 7, so the emblem breaks open in the first seconds and is gone at about 12.6 s, not 20 s; no gold capsules.
 */
const BRICK_REBUILD_START: Partial<SimulatorSettings> = Object.freeze({ brBalls: 6, brEvery: 3, brSize: 7 } as const);
/**
 * --- maze-own-trails --- (round four M1.2, D12) The Maze's start look: its pace (`MAZE_PACE`, the first ball out within 25 s in
 * 14 columns) with each racer painting its corridors in a darker shade of its own colour (mazeRenderer.ts `mazeOwnTrailColor()`), so
 * the board reads as a map of who went where and a racer never vanishes on its own paint. A look, not the run: the engine only
 * hands it to the drawing (`LOOK_ONLY_FIELDS`), so the races, the pace's Find target and every fingerprint stay. The link base,
 * its links and the gallery's red race keep the red trail.
 */
const MAZE_START: Partial<SimulatorSettings> = Object.freeze({ ...MAZE_PACE, mzTrailOwn: true });
/**
 * --- dp-three-start --- (round four M1.3, D5) The Double Pendulum's start look: three pendulums a hair apart (0.05°) over the
 * harp, their trails 2.5 s long, so the first visit sees one swing split into three and the harp still reads under them (the
 * link base: one pendulum and 4 s of trail, nothing new until TIME! at 30 s). Seeds 1–12 in both worlds, which play it the same:
 * the last bobs 0.3 arm lengths apart at 2.7–8.0 s (median 3.7 s; 0.1 apart at 2.2–7.6 s), 871–1,182 sound events (the
 * strings plucked 1,123–1,756 times) and never more than 0.4 s without one; the run is the clip, over at 30.0 s on every seed
 * with TIME!, so Find keeps the page's 30. Both fields are the harp's own, the link base keeps one pendulum and its fingerprint.
 */
const DOUBLE_PENDULUM_START: Partial<SimulatorSettings> = Object.freeze({ dpCount: 3, dpTrailSeconds: 2.5 } as const);
/**
 * --- loop-whole-cycles --- (round four M1.4) Chord Stars' start look: the link base's stars in a clip of 16 s, cut on the seam at
 * 15.0 s to one whole loop of its drawing, hold and fade (the five stars closing once), where the page's 30 s held the same loop
 * twice (16, not 15: the cut sees the seam only before the set length). The run is the link base's, so its fingerprint, its links
 * and Find (the page's 30, whole loops fitted to it) stay.
 */
const STAR_CHORDS_START: Partial<SimulatorSettings> = Object.freeze({ recordingDuration: 16 } as const);

/**
 * A studio address the page starts itself (`clipStartSettings()`): no mode, no seed, no daily challenge, no share code and
 * no setting of its own – only what is not a setting (the language, the campaign tags). Any of them makes it a link, read as
 * it was written.
 */
export function isBareStudioVisit(params: URLSearchParams, linkedQuery: string): boolean {
  for (const key of ["mode", "seed", "daily", "c"]) if (params.has(key)) return false;
  return linkedQuery === "mode=classic";
}
// --- end clip-start ---
/** The look the ring modes start with, render only: a glow round the ball (the bot's own look has it: planner.ts). The camera stays off in every mode. */
const RING_LOOK = { showGlow: true } as const;
