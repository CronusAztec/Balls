import type { ModeId } from "@/lib/physics/types";
import { SEARCH_LOCALES, type SearchLocale } from "@/lib/modeSearch"; // --- panel-basics ---
import { MULTI_BALL_MODES } from "@/lib/physics/ballStats";
import { TWO_BALL_MODES } from "@/lib/physics/engine";
import { isArenaGameMode } from "@/lib/physics/modes/arenaGames";
import { isJdmRhythmMode } from "@/lib/physics/modes/jdmRhythm";
import { ARENA_GAME_KEYS } from "./sections/ArenaGamesSection";
import { BALL_DROP_KEYS } from "./sections/BallDropSection";
import { BALL_INTERACTION_KEYS } from "./sections/BallInteractionSection";
import { BATCH_KEYS } from "./sections/BatchSection";
import { BEAT_DROP_KEYS } from "./sections/BeatDropSection";
import { BOT_KEYS } from "./sections/BotSection";
import { CLIP_CHECK_KEYS } from "./studio/ClipCheck"; // --- clip-check ---
import { BOX_ARENA_KEYS } from "./sections/BoxArenaSection";
import { BULLSEYE_KEYS } from "./sections/BullseyeSection";
import { MERGE_RING_KEYS } from "./sections/MergeRingSection"; // --- merge-ring ---
import { SPIRAL_GLASS_KEYS } from "./sections/SpiralGlassSection"; // --- spiral-glass ---
import { SONG_RING_KEYS } from "./sections/SongRingSection"; // --- song-ring ---
import { SAND_PLATE_KEYS } from "./sections/SandPlateSection"; // --- sand-plate ---
import { BLUEPRINT_KEYS } from "./sections/BlueprintSection"; // --- blueprint ---
import { CAPTION_KEYS } from "./sections/CaptionsSection";
import { COLLISION_PLAYGROUND_KEYS } from "./sections/CollisionPlaygroundSection";
import { DOUBLE_PENDULUM_KEYS } from "./sections/DoublePendulumSection";
import { ESCAPE_MODE_KEYS_BY_MODE } from "./sections/EscapeModeSection";
import { GLASS_KEYS } from "./sections/GlassSection";
import { ILLUSION_KEYS } from "./sections/IllusionSection";
import { PADDLE_KEYS, RUNNER_KEYS } from "./sections/JdmRhythmSection";
import { JOURNEY_KEYS } from "./sections/JourneySection";
import { MULTIPLIER_KEYS } from "./sections/MultipliersSection";
import { MULTIPLIERS_MODE_KEYS } from "./sections/MultipliersModeSection";
import { PENDULUM_WAVE_KEYS } from "./sections/PendulumWaveSection";
import { PICTURE_PAINT_KEYS } from "./sections/PicturePaintSection";
import { POLYRHYTHM_KEYS } from "./sections/PolyrhythmSection";
import { POWER_LAYERS_KEYS } from "./sections/PowerLayersSection";
import { RACE_KEYS } from "./sections/RaceSection";
import { SPLIT_SCREEN_KEYS } from "./sections/ArenasSection";
import { STRING_BATTLE_KEYS } from "./sections/StringBattleSection";
import { TERRITORY_KEYS } from "./sections/TerritorySection"; // --- odd-territory ---
import { MAZE_KEYS } from "./sections/MazeSection"; // --- odd-maze ---
import { CONVEYOR_KEYS, showsRespawn, showsSwarmLimit } from "./sections/ConveyorSection"; // --- gerald-conveyor --- (--- unlimited-sizes --- and the swarm's ceiling)
import { ORB_GRID_KEYS } from "./sections/OrbGridSection"; // --- orb-grid ---
import { FIGHT_LEAGUE_KEYS } from "./sections/FightLeagueSection"; // --- fight-league ---
import { flKeyIdle } from "./sections/fightLeaguePanel"; // --- fight-panel ---
import type { FlRules, FlSoundOption } from "@/lib/physics/modes/fightLeague"; // --- fight-panel ---
import { LAND_CLAIM_KEYS } from "./sections/LandClaimSection"; // --- land-claim ---
import { COLOUR_SORT_KEYS } from "./sections/ColourSortSection"; // --- colour-sort ---
import { STAR_CHORDS_KEYS } from "./sections/StarChordsSection"; // --- chord-stars ---
import { HOOPS_KEYS } from "./sections/HoopsSection"; // --- bead-hoops ---
import { ELLIPSE_FOCI_KEYS } from "./sections/EllipseFociSection"; // --- ellipse-foci ---
import { BEAT_MACHINE_KEYS } from "./sections/BeatMachineSection"; // --- beat-machine ---
import { PERFECT_FIT_KEYS } from "./sections/PerfectFitSection"; // --- perfect-fit ---
import { WAVE_TANK_KEYS } from "./sections/WaveTankSection"; // --- wave-tank ---
import { RING_ESCAPE_KEYS } from "./sections/RingEscapeSection"; // --- ring-escape ---
import { BRICK_REBUILD_KEYS } from "./sections/BrickRebuildSection"; // --- brick-rebuild ---
import { DRAWING_MACHINE_KEYS } from "./sections/DrawingMachineSection"; // --- drawing-machine ---
import { CLIP_HOOK_KEYS, LOOP_HUD_KEYS } from "./sections/LoopSection"; // --- plate-redesign ---
import { VIDEO_BEATS_KEYS } from "./sections/VideoBeatsSection";
import { VORTEX_KEYS } from "./sections/VortexSection";
import { WALL_WOBBLE_KEYS } from "./sections/WallWobbleSection";
import { EXIT_BEHAVIOR_KEYS, SPLAT_BARRIER_KEYS } from "./sections/ExitSplatSection"; // --- gerald-exit-splat ---
import { supportsMovingExits, supportsSplats } from "@/lib/physics/exitSplat"; // --- gerald-exit-splat ---
import { ballRowsOf, type PanelRowSettings } from "@/lib/panelRows"; // --- dead-controls --- (round three S3.1)

/*
 * --- review fix (site-redesign) --- Which of the panel's searchable controls a mode shows: the Wall section's rules (shared
 * with Controls.tsx), every mode's own block of the Mode group and the core controls a mode or a setting leaves out. The
 * command palette lists only these, so an entry never names a control the panel cannot show – another mode's Gravity, Wall
 * Count in a mode without rings, the Multipliers group outside the multiplier modes. (A control that only waits for Show
 * Advanced Options or a collapsed block is still offered: the palette finds it through the search box.)
 */

/** The Wall section's controls in a mode: wall count, thickness, the gap controls (Rotation) and Gap Size itself. */
export function wallControlsOf(mode: ModeId): { wallCount: boolean; thickness: boolean; gapControls: boolean; gapSize: boolean } {
  // --- fight-league --- Fight League has no rings: its arena (a square or a circle) and its rim are the mode's own
  if (mode === "fightLeague") return { wallCount: false, thickness: false, gapControls: false, gapSize: false };
  // --- colour-sort --- Colour Sort's rings are the mode's own: their count, gates, spin and stroke are the Colour Sort block's
  if (mode === "colourSort") return { wallCount: false, thickness: false, gapControls: false, gapSize: false };
  // --- chord-stars --- Chord Stars has no rings: one thin circle, drawn with the wall thickness
  if (mode === "starChords") return { wallCount: false, thickness: true, gapControls: false, gapSize: false };
  // --- bead-hoops --- Spinning Hoops has no rings: its hoops are drawn with the wall thickness
  if (mode === "hoops") return { wallCount: false, thickness: true, gapControls: false, gapSize: false };
  // --- ellipse-foci --- Focus Shot has no rings: the pool is the mode's own (its neon and minimal outlines take the wall thickness)
  if (mode === "ellipseFoci") return { wallCount: false, thickness: true, gapControls: false, gapSize: false };
  // --- beat-machine --- Beat Machines has no rings: its machine (the steps and track, or the bars, tubes, lift and rail) is the mode's own
  if (mode === "beatMachine") return { wallCount: false, thickness: false, gapControls: false, gapSize: false };
  // --- wave-tank --- Wave Tank has no rings: its tank, barrier and bells are the mode's own
  if (mode === "waveTank") return { wallCount: false, thickness: false, gapControls: false, gapSize: false };
  // --- brick-rebuild --- Brick Smash has no rings: its box (or its kaleidoscope's circle) and its bricks are the mode's own
  if (mode === "brickRebuild") return { wallCount: false, thickness: false, gapControls: false, gapSize: false };
  // --- drawing-machine --- Drawing Machines has no rings: its paper and rollers, or its sun and orbits, are the mode's own
  if (mode === "drawingMachine") return { wallCount: false, thickness: false, gapControls: false, gapSize: false };
  // --- perfect-fit --- Perfect Fit has no rings: its box or well and its pieces are the mode's own
  if (mode === "perfectFit") return { wallCount: false, thickness: false, gapControls: false, gapSize: false };
  // --- merge-ring --- Merge Ring has no engine rings: its rim and chute walls are the mode's own, drawn with the wall thickness
  if (mode === "mergeRing") return { wallCount: false, thickness: true, gapControls: false, gapSize: false };
  // --- spiral-glass --- Spiral Glass has no engine rings: its spiral line is the mode's own, drawn with the wall thickness
  if (mode === "spiralGlass") return { wallCount: false, thickness: true, gapControls: false, gapSize: false };
  // --- song-ring --- Song Ring has no engine rings: its one wall is the mode's own, drawn with the wall thickness
  if (mode === "songRing") return { wallCount: false, thickness: true, gapControls: false, gapSize: false };
  // --- sand-plate --- Sand Plate has no engine rings and no walls: its plate is the mode's own
  if (mode === "sandPlate") return { wallCount: false, thickness: false, gapControls: false, gapSize: false };
  // --- blueprint --- Mode Lab has no engine rings: a Blueprint's rim and rings are its own, drawn with the wall thickness
  if (mode === "blueprint") return { wallCount: false, thickness: true, gapControls: false, gapSize: false };
  // --- jdm-illusions --- (illusion) --- jdm-race --- (race) --- jdm-arena-games --- (battle, ctf) --- odd-string-battle --- (stringBattle) --- odd-power-layers --- (powerLayers) --- gerald-vortex --- (vortex) --- gerald-journey --- (journey: a rings stage's size sets its ring count; Gap Size and Rotation still apply) --- gerald-bullseye --- (bullseye) --- beat-drop --- (beatDrop) --- odd-territory --- (territory) --- odd-maze --- (maze)
  const wallCount = !["lines", "accumulation", "multiply", "paint", "target", "colorMatch", "grow", "portal", "drop", "box", "pendulum", "polyrhythm", "collide", "glass", "multipliers", "doublePendulum", "illusion", "race", "stringBattle", "powerLayers", "vortex", "journey", "bullseye", "beatDrop", "territory", "maze"].includes(mode) && !isArenaGameMode(mode) && !isJdmRhythmMode(mode) && mode !== "landClaim" /* --- land-claim --- (no rings) */;
  // --- jdm-illusions --- (illusion) --- jdm-race --- (race) --- jdm-arena-games --- (battle, ctf) --- odd-string-battle --- (stringBattle) --- odd-power-layers --- (powerLayers) --- gerald-vortex --- (vortex) --- gerald-bullseye --- (bullseye) --- beat-drop --- (beatDrop) --- odd-territory --- (territory) --- odd-maze --- (maze)
  const gapControls = !["lines", "paint", "target", "colorMatch", "shatter", "drop", "box", "pendulum", "polyrhythm", "collide", "glass", "multipliers", "doublePendulum", "illusion", "race", "stringBattle", "powerLayers", "vortex", "bullseye", "beatDrop", "territory", "maze"].includes(mode) && !isArenaGameMode(mode) && !isJdmRhythmMode(mode) && mode !== "landClaim" /* --- land-claim --- (no rings) */;
  // --- review fix (ui-i18n) --- Grow builds one gapless ring and Portal's gaps come only from used-up portals: no Gap Size there
  // (their Rotation toggle still applies – Grow's Spin extra, Portal's rotating gaps).
  const gapSize = gapControls && mode !== "grow" && mode !== "portal";
  // Ball Drop, Bouncing Shapes, Pendulum Wave, Metronomes & Polyrhythms and the Collision Playground have no rings, but their
  // pegs, bars, box walls, rigs, guides and containers are drawn with the wall thickness. --- jdm-double-pendulum --- (strings
  // and rods) --- jdm-illusions --- (illusion) --- jdm-race --- (walls, arms) --- jdm-arena-games --- (the arena walls)
  // --- odd-string-battle --- (the ring) --- gerald-vortex --- (the sound rings) --- gerald-bullseye --- (the walls, the
  // landing line, the target's rim) --- beat-drop --- (the obstructions' outlines) --- odd-territory --- (the frame; the Maze
  // draws its own glowing walls)
  const thickness = gapControls || ["drop", "box", "pendulum", "polyrhythm", "collide", "glass", "multipliers", "doublePendulum", "illusion", "race", "stringBattle", "vortex", "bullseye", "beatDrop", "territory"].includes(mode) || isArenaGameMode(mode) || mode === "landClaim" /* --- land-claim --- (the arena's wall) */;
  return { wallCount, thickness, gapControls, gapSize };
}

/**
 * --- low-findings-2 --- The Ball section's core controls in a mode: Ball Speed, Ball Size and Ball Color (with its Rainbow switch).
 * Colour Sort's balls are the mode's own – their speed and size are the Colour Sort block's, and their colours are the sort
 * itself (a single colour or a rainbow would hide what is sorted) – so the page-level three are not shown there.
 * --- review fix (blueprint) --- Mode Lab's balls are the Blueprint's: their speed, size, colour and gravity are the spec's
 * (a Rainbow Ball would hide its teams and tiers), so none of the four page-level controls is shown there either.
 */
export function ballControlsOf(mode: ModeId): { speed: boolean; size: boolean; color: boolean; gravity: boolean } {
  if (mode === "colourSort") return { speed: false, size: false, color: false, gravity: true };
  if (mode === "blueprint") return { speed: false, size: false, color: false, gravity: false };
  return { speed: true, size: true, color: true, gravity: true };
}

/** The arena games' block: the battle's controls in Battle Royale, the flag's in Capture the Flag (the heading and the nudge in both). */
const ARENA_KEYS_OF = (mode: "battle" | "ctf") => ARENA_GAME_KEYS.filter((key) => !key.startsWith(mode === "battle" ? "ctf" : "bt"));

/**
 * Every mode's own block in the Mode group (Controls.tsx modeSpecific()): the search keys of what it renders. A mode
 * shows only its own block (and, while the search box is in use, the Ball or Visual section shows it), so these keys are
 * offered in their mode only – under the Mode group, where the control is.
 */
export const MODE_BLOCK_KEYS: Readonly<Partial<Record<ModeId, readonly string[]>>> = {
  ...ESCAPE_MODE_KEYS_BY_MODE,
  paint: PICTURE_PAINT_KEYS,
  drop: BALL_DROP_KEYS,
  box: BOX_ARENA_KEYS,
  pendulum: PENDULUM_WAVE_KEYS,
  polyrhythm: POLYRHYTHM_KEYS,
  collide: COLLISION_PLAYGROUND_KEYS,
  glass: GLASS_KEYS,
  multipliers: MULTIPLIERS_MODE_KEYS,
  doublePendulum: DOUBLE_PENDULUM_KEYS,
  illusion: ILLUSION_KEYS,
  stringBattle: STRING_BATTLE_KEYS,
  powerLayers: POWER_LAYERS_KEYS,
  race: RACE_KEYS,
  battle: ARENA_KEYS_OF("battle"),
  ctf: ARENA_KEYS_OF("ctf"),
  runner: RUNNER_KEYS,
  paddle: PADDLE_KEYS,
  vortex: VORTEX_KEYS,
  journey: JOURNEY_KEYS,
  bullseye: BULLSEYE_KEYS,
  mergeRing: MERGE_RING_KEYS, // --- merge-ring ---
  spiralGlass: SPIRAL_GLASS_KEYS, // --- spiral-glass ---
  songRing: SONG_RING_KEYS, // --- song-ring ---
  sandPlate: SAND_PLATE_KEYS, // --- sand-plate ---
  blueprint: BLUEPRINT_KEYS, // --- blueprint ---
  beatDrop: BEAT_DROP_KEYS,
  territory: TERRITORY_KEYS, // --- odd-territory ---
  maze: MAZE_KEYS, // --- odd-maze ---
  conveyor: CONVEYOR_KEYS, // --- gerald-conveyor ---
  orbGrid: ORB_GRID_KEYS, // --- orb-grid ---
  fightLeague: FIGHT_LEAGUE_KEYS, // --- fight-league ---
  landClaim: LAND_CLAIM_KEYS, // --- land-claim ---
  colourSort: COLOUR_SORT_KEYS, // --- colour-sort ---
  starChords: STAR_CHORDS_KEYS, // --- chord-stars ---
  hoops: HOOPS_KEYS, // --- bead-hoops ---
  ellipseFoci: ELLIPSE_FOCI_KEYS, // --- ellipse-foci ---
  beatMachine: BEAT_MACHINE_KEYS, // --- beat-machine ---
  waveTank: WAVE_TANK_KEYS, // --- wave-tank ---
  brickRebuild: BRICK_REBUILD_KEYS, // --- brick-rebuild ---
  drawingMachine: DRAWING_MACHINE_KEYS, // --- drawing-machine ---
  perfectFit: PERFECT_FIT_KEYS, // --- perfect-fit ---
};

/** The keys of every mode's block. */
export const MODE_BLOCK_KEY_SET: ReadonlySet<string> = new Set(Object.values(MODE_BLOCK_KEYS).flatMap((keys) => keys ?? []));

/** Search keys that only widen the search box – another word for a control listed under its own key – and name no control. */
const SEARCH_ALIASES: ReadonlySet<string> = new Set([
  "twoBalls", // the Ball Count slider replaced the Two Balls switch
  "timeline", // "Timeline keyframes": the Timeline group's own word (the group's entry covers it)
]);

/** What besides the mode decides whether a core control of the panel shows. */
export interface PanelShown {
  mode: ModeId;
  /** A picture or emoji ball (no Ball Color then). */
  ballPicture: boolean;
  /** --- dead-controls --- (round three S3.1) Brick Smash's Hollow balls (absent: on, its default): its balls wear Ball Color only with them off. */
  brOutline?: boolean;
  /** --- dead-controls --- (round three, fix) Grow's growth law and Colour by size (absent: the approach law, no colour by size): lib/panelRows.ts. */
  growLaw?: PanelRowSettings["growLaw"];
  growHue?: boolean;
  showTrails: boolean;
  glassGates: boolean;
  /** A circular wall is in play (WallWobbleSection's hasWobblyWalls()). */
  wobblyWalls: boolean;
  /** A found run is on the page (its clip length is kept: no Duration slider). */
  simulationFound: boolean;
  /** A top or bottom text is set (the Text Size slider). */
  bannerText: boolean;
  /** Split screen with two or more arenas (the per-arena editor of the Split screen section). */
  arenas: boolean;
  /** A team roster is set (its rows and Add Team). */
  teams: boolean;
  /** At least one caption (the caption form's fields). */
  captions: boolean;
  /** A video plays behind the canvas (its opacity slider). */
  videoBackground: boolean;
  /** The page's optional blocks. */
  videoBeats: boolean;
  batch: boolean;
  bot: boolean;
  /** --- clip-check --- (round five S4.1) the Clip check row (offered where the page offers Find; absent: not offered). */
  clipCheck?: boolean;
  /** --- plate-redesign --- The page is in the house look: the clip's question in the place of the loop HUD (sections/LoopSection.tsx). */
  houseLook?: boolean;
  /** --- fight-panel --- Fight League's rules and sound set (absent: the mode's own): the settings they leave no part in go. */
  flRules?: FlRules;
  flSound?: FlSoundOption;
}

const MULTIPLIER_GROUP_SET: ReadonlySet<string> = new Set(MULTIPLIER_KEYS);
const BALL_INTERACTION_SET: ReadonlySet<string> = new Set(BALL_INTERACTION_KEYS);
const WALL_WOBBLE_SET: ReadonlySet<string> = new Set(WALL_WOBBLE_KEYS);
const EXIT_BEHAVIOR_SET: ReadonlySet<string> = new Set(EXIT_BEHAVIOR_KEYS); // --- gerald-exit-splat ---
const SPLAT_BARRIER_SET: ReadonlySet<string> = new Set(SPLAT_BARRIER_KEYS); // --- gerald-exit-splat ---
const RING_ESCAPE_SET: ReadonlySet<string> = new Set(RING_ESCAPE_KEYS); // --- ring-escape ---
const VIDEO_BEATS_SET: ReadonlySet<string> = new Set(VIDEO_BEATS_KEYS);
const BATCH_SET: ReadonlySet<string> = new Set(BATCH_KEYS);
const BOT_SET: ReadonlySet<string> = new Set(BOT_KEYS);
const CLIP_CHECK_SET: ReadonlySet<string> = new Set(CLIP_CHECK_KEYS); // --- clip-check ---
/** The Split screen section's per-arena editor (ArenasSection's EDITOR_KEYS: everything after the count, layout and sound). */
const SPLIT_EDITOR_SET: ReadonlySet<string> = new Set(SPLIT_SCREEN_KEYS.slice(3));
/** A caption's form (everything but the section's heading and the Add buttons). */
const CAPTION_FORM_SET: ReadonlySet<string> = new Set(CAPTION_KEYS.filter((key) => key !== "captions" && key !== "captionAdd"));

/**
 * Whether a search key of a panel section (Controls.tsx SECTION_KEYS) names a control that section renders in this mode
 * with these settings. A mode block's key is never a section's (it belongs to the Mode group: MODE_BLOCK_KEYS); `multipliers`
 * is whether the Ball section shows its Multipliers group (MultipliersSection's showsMultipliersSection()).
 */
export function sectionKeyShown(key: string, p: PanelShown, multipliers: boolean): boolean {
  if (MODE_BLOCK_KEY_SET.has(key) || SEARCH_ALIASES.has(key)) return false;
  if (key === "ballCount") return MULTI_BALL_MODES.includes(p.mode);
  if (key === "respawnEvery") return showsRespawn(p.mode); // --- gerald-conveyor --- the respawn timer of Classic and Multiply
  if (key === "swarmLimit") return showsSwarmLimit(p.mode); // --- unlimited-sizes --- (the swarm's ceiling: the respawn timer's modes and every mode bounce math copies balls in)
  if (BALL_INTERACTION_SET.has(key)) return TWO_BALL_MODES.includes(p.mode);
  // --- dead-controls --- (round three S3.1) the rows a mode leaves out because they change nothing there (lib/panelRows.ts;
  // --- low-findings-2 --- Colour Sort's, --- review fix (blueprint) --- Mode Lab's); with a picture ball no Ball Color
  if (key === "ballColor") return !p.ballPicture && ballRowsOf(p.mode, p).color;
  if (key === "ballSpeed") return ballRowsOf(p.mode, p).speed;
  if (key === "ballSize") return ballRowsOf(p.mode, p).size;
  if (key === "gravity") return ballRowsOf(p.mode, p).gravity;
  if (MULTIPLIER_GROUP_SET.has(key)) return multipliers;
  const walls = wallControlsOf(p.mode);
  if (key === "wallCount") return walls.wallCount;
  if (key === "wallThickness") return walls.thickness;
  if (key === "gapSize") return walls.gapSize;
  if (key === "rotation") return walls.gapControls;
  if (WALL_WOBBLE_SET.has(key)) return p.wobblyWalls;
  if (key === "trailThickness") return p.showTrails;
  if (key === "videoDuration") return !p.simulationFound;
  if (key === "textSize") return p.bannerText;
  if (key === "vbVideoOpacity") return p.videoBeats && p.videoBackground;
  if (VIDEO_BEATS_SET.has(key)) return p.videoBeats;
  if (BATCH_SET.has(key)) return p.batch;
  if (BOT_SET.has(key)) return p.bot;
  if (CLIP_CHECK_SET.has(key)) return !!p.clipCheck; // --- clip-check ---
  if (SPLIT_EDITOR_SET.has(key)) return p.arenas;
  if (CAPTION_FORM_SET.has(key)) return p.captions;
  if (key === "teamAdd") return p.teams;
  // --- gerald-exit-splat --- the moving exits in the ring modes with one exit a ring, the splat barrier in the ring modes
  if (EXIT_BEHAVIOR_SET.has(key)) return supportsMovingExits(p.mode);
  if (SPLAT_BARRIER_SET.has(key)) return supportsSplats(p.mode);
  // --- ring-escape --- Classic's ring generation (the gap layout, the spin, the rainbow, the time in the ring, the ring sounds)
  if (RING_ESCAPE_SET.has(key)) return p.mode === "classic";
  if (CLIP_HOOK_KEYS.includes(key)) return !!p.houseLook; // --- plate-redesign ---
  if (LOOP_HUD_KEYS.includes(key)) return !p.houseLook;
  return true;
}

/** --- fight-panel --- Fight League's own settings that do nothing as the page stands (the house look, the rules, the sound set): out of the panel, the search and the palette. */
export const fightHides = (key: string, p: PanelShown): boolean => p.mode === "fightLeague" && flKeyIdle(key, { house: !!p.houseLook, rules: p.flRules, sound: p.flSound });

/**
 * --- review fix (panel-basics) --- Whether a key the panel's search box matched shows a control among the results: the
 * mode's own block shows there (in the Ball or Visual results), a search alias shows what it names, any other key as
 * sectionKeyShown() says. A group whose matches all fail this gets no heading in the results.
 */
export function searchKeyShown(key: string, p: PanelShown, multipliers: boolean): boolean {
  if (fightHides(key, p)) return false; // --- fight-panel ---
  if ((MODE_BLOCK_KEYS[p.mode] ?? []).includes(key)) return true;
  if (key === "twoBalls") return sectionKeyShown("ballCount", p, multipliers);
  if (SEARCH_ALIASES.has(key)) return true;
  return sectionKeyShown(key, p, multipliers);
}

/*
 * --- panel-basics --- The words a visitor types for a control besides its label: "colour" for a label that says Color,
 * "length" or "seconds" for the clip's Duration, "hook" or "title" for the top text, "logo" for the watermark. Like the
 * modes' search words (lib/modeSearch.ts) they are never shown: a page answers to its own language's words and the
 * English ones. The panel's search box (Controls.tsx matches()) and the command palette (its entries' `words`) read them.
 * Keep each list to what the control is called elsewhere: no word that names another control or a mode.
 */
export const SETTING_SEARCH_WORDS: Readonly<Record<string, Record<SearchLocale, string>>> = {
  ballColor: { en: "colour color", pl: "kolor barwa", es: "color" },
  wallColor: { en: "colour color ring", pl: "kolor barwa pierścień", es: "color anillo" },
  // (--- plate-redesign --- a block of several rows answers to every row's own name: Ball Glow and Wall Glow stand under
  // Trails, Reactive BG under Color Trail. tests/siteRedesign.test.ts reads the names out of the messages)
  trails: { en: "ball wall glow light", pl: "poświata piłki ścian blask", es: "brillo de las pelota paredes luz" },
  colorTrail: { en: "colour reactive bg background", pl: "kolor reaktywne tło", es: "color fondo reactivo" },
  themeBackground: { en: "colour color", pl: "kolor tła", es: "color de" },
  paintBeatSource: { en: "manual bpm", pl: "ręczne", es: "" },
  themeTrail: { en: "color", pl: "kolor", es: "color" },
  theme: { en: "look style colours colors", pl: "wygląd styl kolory", es: "aspecto estilo colores" },
  ballSize: { en: "big small radius", pl: "duża mała promień", es: "grande pequeña radio" },
  ballSpeed: { en: "fast slow", pl: "szybko wolno szybkość", es: "rápido lento" },
  videoDuration: { en: "length clip seconds long", pl: "długość klip sekundy", es: "longitud clip segundos" },
  videoResolution: { en: "format size vertical aspect recording", pl: "format rozmiar pion proporcje nagrania", es: "formato tamaño vertical proporción de grabación" },
  topText: { en: "hook title headline caption text", pl: "haczyk tytuł nagłówek napis tekst", es: "gancho título titular texto" },
  clipHook: { en: "loop hud hook title headline text", pl: "hud pętli haczyk tytuł nagłówek napis tekst", es: "hud de bucle gancho título titular texto" }, // --- plate-redesign ---
  clipHookLine: { en: "question loop hud subtitle text", pl: "pytanie hud pętli podtytuł tekst", es: "pregunta hud de bucle subtítulo texto" }, // --- plate-redesign ---
  bottomText: { en: "caption subtitle text", pl: "napis podpis tekst", es: "subtítulo texto" },
  customWatermark: { en: "logo", pl: "logo znak", es: "logo marca" },
  textSize: { en: "font", pl: "czcionka", es: "fuente" },
  publish: { en: "share post upload", pl: "udostępnij opublikuj wrzuć", es: "compartir publicar subir" },
  viralBot: { en: "planner plan clips", pl: "planer plan klipy", es: "planificador plan clips" },
  batchRender: { en: "many bulk", pl: "wiele seria", es: "varios serie" },
};

/** --- panel-basics --- The search words of a control on a page in `locale`: its language's, then the English ones ("" for none). */
export function settingSearchWords(key: string, locale: string): string {
  const words = SETTING_SEARCH_WORDS[key];
  if (!words) return "";
  const own = (SEARCH_LOCALES as readonly string[]).includes(locale) && locale !== "en" ? words[locale as SearchLocale] : "";
  return own ? `${own} ${words.en}` : words.en;
}

// --- panel-search-words --- (round five sweep) every word typed is found on its own, in any order: "loop clip" found nothing
// in a loop mode (the query was one substring). A query of one word, or a phrase in a label, finds what it found
/** Whether the panel's search finds a control: each word of the query in its key, its label or its search words. */
export function settingMatches(query: string, key: string, label: string, locale: string): boolean {
  const words = settingSearchWords(key, locale).split(" ").filter(Boolean);
  const lowLabel = label.toLowerCase();
  const lowKey = key.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((term) => lowKey.includes(term) || lowLabel.includes(term) || words.some((word) => word.includes(term)));
}
