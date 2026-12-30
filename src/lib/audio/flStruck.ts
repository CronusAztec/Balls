import type { SoundEvent } from "@/lib/physics/types";
import { FL_BY_ID, type FlWeaponKind } from "@/lib/physics/modes/fightLeagueRoster";
import { FL2_HEAVY } from "@/lib/physics/modes/fightLeagueRules2";
import { FL_SHAPE_KIND } from "./flRecipes";
import { FL_STRUCK_LEVELS } from "./flStruckLevels";
import { FL_STRUCK_MARKS, FL_STRUCK_MOVES, FL_STRUCK_VARIANTS, flStruckBlow, flStruckPitch, type FlStruckForm, type FlStruckMark, type FlStruckMaterial, type FlStruckMove, type FlStruckWeight } from "./flStruckRecipes";
import { flTrimKey } from "./flRecipes";
import type { FlBus, FlClipLookup, FlClipSlot, FlResolution, FlVoice } from "./flSoundResolve";

/**
 * --- struck --- Fight League's sound set "struck" (`flSnd=struck`), the resolver half: which row of flStruckRecipes.ts a cue
 * plays, how loud and in what order. Pure, like flSoundResolve.ts, which hands it every cue while the set is on.
 *
 * Loudness: a row is placed at its class's level on a small speaker (`FL_STRUCK_LUFS`), not at a peak. A movement stands
 * 6 dB under a light blow, a heavy blow 5 dB over it, the last blow 5 dB over that, and the verdict is back at a heavy one.
 *
 * Under the heavy rules a step's damage to one fighter is ONE cue, "blow", written from the same entry the picture reads (`FlBlow`):
 * the sound is light, heavy or last by the same shares, on the same step. The single hits it is made of say so (`flShare`) and
 * are silent here. Under the classic rules, which know no such cue, the hits themselves sound, by their damage.
 *
 * What the set leaves out on purpose: the announcer, every fanfare, crowd, riser and tag sting, the time warp, the chord under the
 * verdict (fightLeague.ts `stepEndChord()`), a glowing blade's hum (it speaks when it moves) and the low-health heartbeat (the weapon
 * that grows says it). The user's own clips play as in every set.
 */

/** The level of each class in a finished clip (LUFS, the loudest 100 ms on the model of flPhoneLoudness.ts). */
export const FL_STRUCK_LUFS = { move: -38, report: -36, tap: -38, guard: -33, grow: -29, rise: -36, release: -32, bed: -41, light: -31, heavy: -24.5, last: -15, verdict: -30 } as const;
/** A blow's level moves with its share of the victim's full health, around its class: this many dB either way. */
const LIGHT_SPREAD_DB = 2.5;
const HEAVY_SPREAD_DB = 1.5;
/** A fighter that falls while others fight on: the last blow's sound, this much softer (dB). */
const FELL_DB = -3;
/** The verdict waits this long after the last blow (s): the blow, its room, then a moment with nothing in it. */
export const FL_STRUCK_VERDICT_AFTER = 0.8;
/** How much of a blow goes to the shared room. */
const ROOM: Readonly<Record<FlStruckWeight, number>> = { light: 0.35, heavy: 0.5, last: 0.6 };

const MATERIAL_OF: Readonly<Record<FlWeaponKind, FlStruckMaterial>> = {
  sword: "blade", cards: "blade", hammer: "blunt", chain: "blunt", shield: "blunt", tail: "blunt", fists: "fist", web: "fist", claws: "claw", whip: "claw", ice: "claw",
  bow: "shot", gun: "shot", shotgun: "shot", wand: "energy", staff: "energy", book: "energy", fire: "energy", beam: "energy", spark: "energy", bomb: "bomb",
};
/** A kind's own place within its material (× the body's pitch). */
const KIND_PITCH: Readonly<Partial<Record<FlWeaponKind, number>>> = { cards: 1.14, shield: 1.12, chain: 1.05, hammer: 0.94, web: 0.92, whip: 1.08, shotgun: 0.9, bow: 1.08, wand: 1.1, staff: 0.92, book: 0.95, fire: 0.9 };
const MOVE_OF: Readonly<Record<FlWeaponKind, FlStruckMove>> = {
  sword: "edge", cards: "throw", hammer: "head", chain: "head", shield: "throw", tail: "head", fists: "hand", web: "throw", claws: "hand", whip: "edge", ice: "cast",
  bow: "string", gun: "gun", shotgun: "scatter", wand: "cast", staff: "cast", book: "cast", fire: "breath", beam: "ray", spark: "zap", bomb: "throw",
};
const REPORTS: ReadonlySet<FlStruckMove> = new Set(["gun", "scatter", "string"]);
/** The shapes a gun throws that are no bullet. */
const GLOWING: ReadonlySet<string> = new Set(["repulsor", "plasma", "fireball", "bolt", "portal", "spearbolt", "ki", "hadouken", "charge"]);
/** An ability's own blow, by its primitive (the others strike with what they throw). */
const PRIM_MATERIAL: Readonly<Record<string, FlStruckMaterial>> = {
  choke: "energy", drain: "energy", beam: "energy", lightning: "energy", confuse: "energy", freezeAll: "claw", arenaCuts: "blade", blinkStrike: "blade", trap: "shot", summon: "fist", decoys: "fist",
  invulnerable: "blunt", giantHit: "blunt", shockwave: "bomb", reflect: "energy", fireRing: "energy",
};
/** The powers whose cast is an event of its own; the others leave the hand like a shot of light. */
const RELEASES: ReadonlySet<string> = new Set(["shockwave", "lightning", "wall", "freezeAll", "transform", "fireRing", "giantHit"]);

const db = (x: number) => Math.pow(10, x / 20);

function silent(why: string): FlResolution {
  return { source: "silent", voices: [], why };
}

/** A voice of the set: its row at pitch `h` (measured at `trimH`), `lufs` loud. */
function voice(text: string, bus: FlBus, lufs: number, extra: Partial<FlVoice> = {}, trimH = 440): FlVoice {
  const level = FL_STRUCK_LEVELS[flTrimKey(text, trimH)];
  return { source: "struck", recipe: text, bus, delay: 0, gain: db(lufs - (level ?? lufs)), h: trimH, trimH, rMul: 1, tier: "oneShot", held: false, loop: false, raw: true, duck: "none", ...extra };
}

function one(v: FlVoice): FlResolution {
  return { source: "struck", voices: [v] };
}

function move(name: FlStruckMove, form: FlStruckForm, merge: string): FlResolution {
  // (a grown weapon moves lower too)
  const report = REPORTS.has(name);
  return one(voice(FL_STRUCK_MOVES[name], report || name !== "edge" && name !== "head" && name !== "hand" && name !== "glow" ? "shoot" : "swing", (report ? FL_STRUCK_LUFS.report : FL_STRUCK_LUFS.move) + (form - 1), { merge }));
}

function mark(name: FlStruckMark, bus: FlBus, lufs: number, extra: Partial<FlVoice> = {}): FlResolution {
  return one(voice(FL_STRUCK_MARKS[name], bus, lufs, extra));
}

/** Whether a blade glows: the glowing style, or the double blade of the space saga (every other double blade is steel). */
function glows(ev: SoundEvent): boolean {
  return ev.flWeapon === "sword" && (ev.flStyle === "glow" || (ev.flStyle === "double" && !!ev.flId && FL_BY_ID.get(ev.flId)?.division === "starWars"));
}

/** What a cue's weapon is made of, and its pitch within the material: the kind's place and the fighter's own weapon (a heavier one lower). */
function materialOf(ev: SoundEvent): { material: FlStruckMaterial; pitch: number; kind: FlWeaponKind | null } {
  const weapon = ev.flWeapon && ev.flWeapon in MATERIAL_OF ? (ev.flWeapon as FlWeaponKind) : null;
  const kind = weapon ?? (ev.flShape ? ((FL_SHAPE_KIND as Record<string, FlWeaponKind | undefined>)[ev.flShape] ?? null) : null);
  const spec = weapon && ev.flId ? FL_BY_ID.get(ev.flId)?.weapons.find((w) => w.kind === weapon) : undefined;
  const material = kind
    ? glows(ev) || (kind === "gun" && GLOWING.has(ev.flShape ?? spec?.shape ?? "")) ? "energy" : MATERIAL_OF[kind]
    : ((ev.flPrim ? PRIM_MATERIAL[ev.flPrim] : undefined) ?? "blunt");
  const damage = spec?.damage ?? 0;
  const own = damage > 0 ? Math.max(0.92, Math.min(1.1, Math.pow(8 / damage, 0.18))) : 1;
  return { material, kind, pitch: (kind ? (KIND_PITCH[kind] ?? 1) : 1) * own };
}

const formOf = (ev: SoundEvent): FlStruckForm => (ev.flForm === 2 || ev.flForm === 3 ? ev.flForm : 1);

/** A blow's voice: its material, weight, form and variant, `lufs` loud. */
function blow(ev: SoundEvent, weight: FlStruckWeight, lufs: number, extra: Partial<FlVoice> = {}): FlVoice {
  const { material, pitch } = materialOf(ev);
  const form = formOf(ev);
  // the variants in turn: the blow's own count, or (a classic hit) the fighter's cue counter
  const variant = ev.flCue === "blow" ? Math.max(0, Math.round(ev.flVariant ?? 0)) % FL_STRUCK_VARIANTS : Math.min(FL_STRUCK_VARIANTS - 1, Math.floor((ev.flVar ?? 0.5) * FL_STRUCK_VARIANTS));
  const h = flStruckPitch(material, form);
  return voice(flStruckBlow(material, weight, variant, form), "hit", lufs, { h: h * pitch, room: ROOM[weight], merge: weight, ...extra }, h);
}

/** Light or heavy, and how loud, by the share of the victim's full health one step took. */
export function flStruckTier(share: number): { weight: "light" | "heavy"; lufs: number } {
  const s = Math.max(0, share);
  if (s >= FL2_HEAVY) return { weight: "heavy", lufs: FL_STRUCK_LUFS.heavy + HEAVY_SPREAD_DB * Math.max(-1, Math.min(1, (s - 0.2) / 0.08)) };
  return { weight: "light", lufs: FL_STRUCK_LUFS.light + LIGHT_SPREAD_DB * Math.max(-2, Math.min(1, (s - 0.06) / 0.05)) };
}

/** The last blow: on the match's bus, everything else down under it. `fell`: others fight on. */
function last(ev: SoundEvent, fell: boolean): FlVoice {
  return blow(ev, "last", FL_STRUCK_LUFS.last + (fell ? FELL_DB : 0), { bus: "match", duck: fell ? "bed" : "last" });
}

/**
 * The voices of cue `ev` in the struck set. `slot` names the clip slot a cue plays from (flSoundResolve.ts `flClipSlotOf()`):
 * a clip the user added plays in the sound's place, at the sound's own time. Never null: a cue the set has no sound for is
 * silent by design.
 */
export function resolveStruck(ev: SoundEvent, clips: FlClipLookup | null, slot: (cue: string, row?: string) => FlClipSlot | null): FlResolution {
  const cue = ev.flCue as string;
  const row = ev.flRow;
  if (clips && ev.flId) {
    // (a hit that is part of a blow leaves its clip to the blow)
    const s = cue === "blow" ? "hit" : cue === "hit" && ev.flShare !== undefined ? null : slot(cue, row);
    const c = s ? clips.clip(ev.flId, s) : null;
    if (c) {
      const own: FlVoice = { source: "clip", clip: c.key, bus: cue === "match" ? "match" : cue === "blow" ? "hit" : slotBus(cue), delay: 0, gain: 1, h: 440, rMul: 1, tier: "oneShot", held: false, loop: false };
      // the last blow keeps its weight under the victim's own clip
      return cue === "blow" && ev.flKo ? { source: "clip", voices: [own, last(ev, ev.flKo === 1)] } : { source: "clip", voices: [own] };
    }
  }
  switch (cue) {
    case "blow": {
      if (ev.flKo) return one(last(ev, ev.flKo === 1));
      const t = flStruckTier(ev.flShare ?? 0);
      return one(blow(ev, t.weight, t.lufs, { duck: t.weight === "heavy" ? "bed" : "none" }));
    }
    case "hit":
    case "impact": {
      if (ev.flShare !== undefined) return silent("a part of its blow");
      if (cue === "impact" && ev.flLevel === undefined) return mark("tap", "hit", FL_STRUCK_LUFS.tap, { merge: "tap" });
      // a classic hit: heavy from the giant hit's thump, else by the damage its level was made of (0.45 + damage / 20)
      const level = Math.max(0.05, Math.min(1, ev.flLevel ?? 0.7));
      const t = ev.flPrim === "giantHit" ? flStruckTier(0.25) : flStruckTier(Math.min(FL2_HEAVY - 1e-6, (20 * Math.max(0, level - 0.45)) / 100));
      const v = blow(ev, t.weight, t.lufs, { duck: t.weight === "heavy" ? "bed" : "none" });
      return one({ ...v, gain: v.gain / level });
    }
    case "swing":
      return move(glows(ev) ? "glow" : MOVE_OF[materialOf(ev).kind ?? "fists"], formOf(ev), "swing");
    case "shoot": {
      const { material, kind } = materialOf(ev);
      return move(kind === "gun" && material === "energy" ? "cast" : MOVE_OF[kind ?? "wand"], formOf(ev), "shoot");
    }
    case "return":
    case "ricochet":
    case "graze":
    case "snag":
      return mark("tap", "shoot", FL_STRUCK_LUFS.tap - (cue === "graze" ? 3 : 0), { merge: "tap" });
    case "blink":
      return move("throw", 1, "shoot");
    case "block":
    case "immune":
      return mark("block", "hit", FL_STRUCK_LUFS.guard, { room: 0.3, merge: "guard" });
    case "clash":
      return mark("clash", "hit", FL_STRUCK_LUFS.guard + 2, { room: 0.35, merge: "guard" });
    case "grow":
      return mark(isBody(ev) ? "growBody" : "growSteel", "ability", FL_STRUCK_LUFS.grow, { room: 0.35, rMul: 1 });
    case "telegraph":
      return mark("rise", "ability", FL_STRUCK_LUFS.rise);
    case "fire":
      if (ev.flPrim === "shockwave" && ev.flForm === undefined) return one(blow(ev, "heavy", FL_STRUCK_LUFS.heavy, { bus: "ability", duck: "bed" })); // (a classic shockwave's hits are silent: this is them)
      return ev.flPrim && RELEASES.has(ev.flPrim) ? mark("release", "ability", FL_STRUCK_LUFS.release, { room: 0.4 }) : one(voice(FL_STRUCK_MOVES.cast, "ability", FL_STRUCK_LUFS.report));
    case "spin":
      return one(voice(FL_STRUCK_MOVES.head, "ability", FL_STRUCK_LUFS.report));
    case "explode":
      return one(voice(flStruckBlow("bomb", "light", 0, 1), "ability", FL_STRUCK_LUFS.release, { room: 0.5 }, flStruckPitch("bomb", 1)));
    case "loopStart":
      if (!ev.flPrim) return silent("no hum: a glowing blade speaks when it moves");
      return mark("bed", "ability", FL_STRUCK_LUFS.bed, { loop: true, held: true, tier: "sustain" });
    case "loopStop":
      return silent("loop stop");
    case "match":
      return resolveStruckMatch(ev);
    case "announcer":
      return silent("no announcer in this set");
    default:
      return silent(`${cue}: none by design`);
  }
}

/** Hands and powers grow with a duller ring than steel. */
function isBody(ev: SoundEvent): boolean {
  const m = materialOf(ev).material;
  return m === "fist" || m === "energy";
}

function slotBus(cue: string): FlBus {
  return cue === "fire" ? "ability" : cue === "hit" ? "hit" : cue === "swing" ? "swing" : "shoot";
}

function resolveStruckMatch(ev: SoundEvent): FlResolution {
  const after = { after: FL_STRUCK_VERDICT_AFTER, room: 0.3, merge: "verdict" };
  switch (ev.flRow) {
    case "ko":
    case "finalKo":
    case "doubleKo":
      // (under the heavy rules the blow that felled it has its own cue: `flKo` says so)
      return ev.flKo !== undefined ? silent("the blow is its own cue") : one(last(ev, ev.flRow === "ko"));
    case "win":
      return ev.flVariant === 1 ? silent("between two matches: the verdict comes with the last") : mark("verdict", "match", FL_STRUCK_LUFS.verdict, after);
    case "draw":
      return mark("note", "match", FL_STRUCK_LUFS.verdict - 1, after);
    case "suddenDeath":
      return mark("note", "match", FL_STRUCK_LUFS.verdict - 4, { room: 0.3 });
    case "vs":
      return one(blow(ev, "heavy", FL_STRUCK_LUFS.heavy, { bus: "match", duck: "bed" }));
    case "tick":
    case "clock":
    case "round":
      return mark("count", "match", FL_STRUCK_LUFS.guard);
    case "immune":
      return mark("block", "hit", FL_STRUCK_LUFS.guard, { room: 0.3, merge: "guard" });
    default:
      return silent(`${ev.flRow}: none by design`);
  }
}
