/**
 * --- struck --- Fight League's sound set "struck" (`flSnd=struck`), the DATA half: every row of it in the recipe notation of
 * flSynth.ts. flStruck.ts picks a cue's row, flMixer.ts plays it. The set is about weight: a blow is loud, a movement is
 * quiet, the last blow is the loudest thing in the fight and the verdict stands under it.
 *
 * A blow is four parts, whatever struck it:
 *  - the CONTACT, 2 to 4 kHz for 8 to 14 ms: what tells a blade from a fist;
 *  - the BODY, 300 to 900 Hz for 60 to 110 ms, driven: the weight a phone's speaker can play;
 *  - the SUB, 60 to 150 Hz: for headphones, never the only carrier of the weight;
 *  - the ROOM, one short space shared by every blow (flMixer.ts), which is no layer here.
 * Seven materials, each light, heavy and last, in three variants taken in turn. A grown weapon (form 2, form 3) strikes two and
 * four semitones lower, form 3 with more body.
 *
 * Original synthesis only, as every row of flRecipes.ts (its AVOID-LIST holds here too): no sample, no voice, no melody; the
 * verdict is two struck notes, a falling fifth. Every row has its trim in flRecipeTrims.ts (peak 0.40) and, on top of it, its
 * loudness on a small speaker in flStruckLevels.ts, so the mixer can place it at its class's level. Both files are generated:
 * run `node scripts/fl-sound-trims.mjs` after changing a row.
 */

export const FL_STRUCK_MATERIALS = ["blade", "blunt", "fist", "claw", "shot", "energy", "bomb"] as const;
export type FlStruckMaterial = (typeof FL_STRUCK_MATERIALS)[number];
export const FL_STRUCK_WEIGHTS = ["light", "heavy", "last"] as const;
export type FlStruckWeight = (typeof FL_STRUCK_WEIGHTS)[number];
/** The variants of a blow, taken in turn. */
export const FL_STRUCK_VARIANTS = 3;
export type FlStruckForm = 1 | 2 | 3;
/** A form's pitch: two semitones down a step. */
export const FL_STRUCK_FORM_PITCH: Readonly<Record<FlStruckForm, number>> = { 1: 1, 2: 0.8909, 3: 0.7937 };

/** The body's pitch H (Hz) of each material at form 1. */
export const FL_STRUCK_H: Readonly<Record<FlStruckMaterial, number>> = { blade: 560, blunt: 440, fist: 480, claw: 640, shot: 560, energy: 520, bomb: 420 };

/** What sets one material apart: its contact (centre, width, ms, gain), its body's layers and its sub's drop and gain. */
interface Material {
  hz: number;
  q: number;
  ms: number;
  contact: number;
  /** The body at a length `d` (ms) and a gain `k`; `v` the variant's own shift of the noise's centre. */
  body: (d: number, k: number, v: number) => string[];
  sub: readonly [number, number, number];
}

const n = (x: number) => String(Number(x.toPrecision(4)));

const MATERIALS: Readonly<Record<FlStruckMaterial, Material>> = {
  // a tear and a short, damped bar of steel
  blade: {
    hz: 3300, q: 0.9, ms: 12, contact: 0.5,
    body: (d, k, v) => [`pn bpH*${n(1.7 * v)}>H*${n(0.95 * v)}/55q.9 ws2 e1/${n(d)} p${n(0.8 * k)}`, `sin H*1.1>H*.7/40 ws2 e1/${n(0.8 * d)} p${n(0.2 * k)}`, `bar H*1.35 [${n(0.06 * k)}/${n(1.6 * d)} ${n(0.035 * k)}/${n(1.1 * d)}]`],
    sub: [135, 62, 0.14],
  },
  // a dull knock: a hammer's head, a chain's weight, a shield's edge
  blunt: {
    hz: 2300, q: 0.8, ms: 12, contact: 0.36,
    body: (d, k, v) => [`sin H*1.5>H*.8/40 ws3 e1/${n(d)} p${n(0.32 * k)}`, `bn bpH*${n(1.15 * v)}q.8 e1/${n(1.1 * d)} p${n(0.42 * k)}`],
    sub: [145, 58, 0.24],
  },
  // skin and bone: the shortest contact, a softer body
  fist: {
    hz: 2250, q: 0.8, ms: 9, contact: 0.34,
    body: (d, k, v) => [`sin H*1.25>H*.7/35 ws3 e1/${n(0.9 * d)} p${n(0.3 * k)}`, `pn bpH*${n(1.4 * v)}q.8 e1/${n(0.8 * d)} p${n(0.55 * k)}`],
    sub: [150, 64, 0.2],
  },
  // three rakes a few milliseconds apart
  claw: {
    hz: 3000, q: 1, ms: 9, contact: 0.36,
    body: (d, k, v) => [`pn bpH*${n(1.8 * v)}>H*${n(1.05 * v)}/45q.9 ws2 e1/${n(0.75 * d)} p${n(0.75 * k)} x3/14*.86`, `sin H>H*.65/35 ws2 e1/${n(0.8 * d)} p${n(0.18 * k)}`],
    sub: [130, 66, 0.12],
  },
  // a small hard thing arriving: a bullet, an arrow
  shot: {
    hz: 2800, q: 0.9, ms: 8, contact: 0.46,
    body: (d, k, v) => [`sin H*1.7>H*.75/25 ws3 e1/${n(0.8 * d)} p${n(0.3 * k)}`, `bn bpH*${n(1.2 * v)}q.9 e1/${n(0.9 * d)} p${n(0.34 * k)}`],
    sub: [125, 64, 0.16],
  },
  // a round, dark burst: a wand, a beam, a glowing blade
  energy: {
    hz: 2500, q: 0.9, ms: 11, contact: 0.3,
    body: (d, k, v) => [`tri H*1.3>H*.8/60 m.5i1.2>0/70 lp2600 e2/${n(1.1 * d)} p${n(0.34 * k)}`, `pn bpH*${n(1.5 * v)}>H*${n(0.8 * v)}/70q.9 ws2 e2/${n(d)} p${n(0.55 * k)}`],
    sub: [115, 60, 0.18],
  },
  // a burst close by: the longest body, no fizz
  bomb: {
    hz: 2250, q: 0.7, ms: 14, contact: 0.34,
    body: (d, k, v) => [`bn bpH*${n(1.5 * v)}>H*${n(0.85 * v)}/110q.7 ws2 e2/${n(1.3 * d)} p${n(0.6 * k)}`, `sin H*1.35>H*.7/50 ws3 e1/${n(d)} p${n(0.24 * k)}`],
    sub: [105, 46, 0.26],
  },
};

/** What a weight does to the parts: the body's length (ms) and gain, the sub's length and gain, the contact's gain. */
const WEIGHTS: Readonly<Record<FlStruckWeight, { d: number; body: number; subMs: number; sub: number; contact: number }>> = {
  light: { d: 64, body: 1, subMs: 90, sub: 0.6, contact: 1 },
  heavy: { d: 100, body: 1.25, subMs: 200, sub: 1, contact: 1 },
  last: { d: 110, body: 1.35, subMs: 380, sub: 1.15, contact: 1.1 },
};

/** The variants: the contact's centre, the body's noise, the body's length. */
const VARIANTS: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [1.12, 0.92, 1.08],
  [0.9, 1.09, 0.94],
];

/** The text of one blow. `H` is the body's pitch: the caller plays it at `flStruckPitch(material, form)`. */
export function flStruckBlow(material: FlStruckMaterial, weight: FlStruckWeight, variant: number, form: FlStruckForm): string {
  const m = MATERIALS[material];
  const w = WEIGHTS[weight];
  const [ck, bk, dk] = VARIANTS[((variant % FL_STRUCK_VARIANTS) + FL_STRUCK_VARIANTS) % FL_STRUCK_VARIANTS];
  const grown = form === 3 ? 1.2 : 1;
  const layers = [
    `wn bp${n(m.hz * ck)}q${n(m.q)} lp7000 d${n(m.ms)} p${n(m.contact * w.contact)}`,
    ...m.body(w.d * dk * (form === 3 ? 1.1 : 1), w.body * grown, bk),
    `sin ${m.sub[0]}>${m.sub[1]}/${n(0.6 * w.subMs)} e2/${w.subMs} p${n(m.sub[2] * w.sub * grown)}`,
  ];
  // the last blow's own tail: a low, soft rest under the room, still in a phone's range, gone before the silence
  if (weight === "last") layers.push(`bn bpH*1.05>H*.75/300q.7 e4/430 p${n(0.3 * grown)}`, "sin H*.75>H*.6/200 e4/330 p.07");
  const text = layers.join(" + ");
  return `${weight}(${Math.ceil(blowMs(text))}) ${text}`;
}

/** How long a composed blow lasts (ms): its longest envelope with its repeats (the parser's own arithmetic, for the header). */
function blowMs(text: string): number {
  let end = 0;
  for (const l of text.split(" + ")) {
    const e = / e([\d.]+)\/([\d.]+)/.exec(l);
    const d = / d([\d.]+)/.exec(l);
    const bar = /\[[\d.]+\/([\d.]+)/.exec(l);
    const rep = / x(\d+)\/([\d.]+)/.exec(l);
    const len = e ? Number(e[1]) + Number(e[2]) : d ? Number(d[1]) : bar ? Number(bar[1]) + 1 : 0;
    end = Math.max(end, len + (rep ? (Number(rep[1]) - 1) * Number(rep[2]) : 0));
  }
  return end;
}

/** The pitch H a blow of `material` plays at with a weapon of `form`. */
export function flStruckPitch(material: FlStruckMaterial, form: FlStruckForm): number {
  return Math.round(FL_STRUCK_H[material] * FL_STRUCK_FORM_PITCH[form] * 100) / 100;
}

/* ------------------------------------------------------------------ everything that is no blow */

/** The movements: air for what is swung or thrown, a short report for what is fired. None of them has a sub or a tail. */
export const FL_STRUCK_MOVES = {
  /** Air: a blade, a heavy head, a hand or a claw, a glowing blade. */
  edge: "edge(150) pn bp650>1900/90q1.1 e60/90 p1 + wn bp2400q1 lp5000 e60/60 p.1",
  head: "head(190) pn bp380>1150/120q1 e85/105 p1",
  hand: "hand(95) pn bp600>1500/60q1 e35/60 p1",
  glow: "glow(200) tri 150>210/90>140@90/100 lp1400 e60/140 p.3 + pn bp500>1100/110q1 e60/140 p.7",
  /** Something let go: a card, a knife, a hammer thrown, a bomb lobbed. */
  throw: "throw(130) pn bp700>1700/70q1.1 e45/85 p1",
  /** Reports. */
  gun: "gun(75) wn bp1500q.8 lp5000 ws2 d32 p.5 + sin 420>170/40 ws2 e1/70 p.3",
  scatter: "scatter(150) pn bp1100>500/120q.7 ws2 e1/145 p.7 + sin 300>120/70 ws2 e1/110 p.28",
  string: "string(120) ks 196 d.98 d118 p.4 + pn bp1500>900/60q2 e5/60 p.4",
  cast: "cast(160) tri 330>440/90 lp1500 e25/130 p.3 + pn bp900>1500/90q1 e25/110 p.5",
  zap: "zap(90) wn bp2200q1.2 lp5000 d10 p.4 x3/22*.7 + tri 520>300/60 lp1800 e2/85 p.25",
  breath: "breath(420) pn bp420>900/200q.8 e90/330 p1",
  ray: "ray(340) tri 220 a24/.3 lp1400 e30/300 p.3 + pn bp800q1 e30/300 p.5",
} as const;
export type FlStruckMove = keyof typeof FL_STRUCK_MOVES;

/** The rest of the fight: guards, small contacts, the power's rise and release, the weapon's change, the match's own. */
export const FL_STRUCK_MARKS = {
  /** A guard holds: steel, short. Two weapons meet: the same, twice as full. */
  block: "block(150) wn bp2600q.9 lp6000 d10 p.3 + bar 620 [.16/140 .08/90 .03/50] + sin 330>240/40 ws2 e1/80 p.16",
  clash: "clash(190) wn bp2900q.9 lp6000 d11 p.36 + bar 540 [.16/180 .1/120 .04/70] + bar 583 [.09/140 .05/90] + sin 300>200/40 ws2 e1/90 p.16",
  /** A small contact: a shot on a wall, a decoy gone, a graze. */
  tap: "tap(60) wn bp1900q1 lp5000 d8 p.3 + sin 620>420/30 e1/58 p.3",
  /** A power: one low rise while its ring closes (a telegraph of 400 ms; it stretches with a longer one), then its release. */
  rise: "rise(400) sin 150>300/380 e340/50 p.3 + pn bp300>850/380q.9 e350/45 p.8",
  release: "release(230) bn bp620>360/110q.7 ws2 e3/190 p.6 + sin 420>260/70 ws2 e2/120 p.2 + sin 100>55/140 e3/225 p.2",
  /** The weapon grows: a struck clang, and a second one 60 ms later. Steel, or a duller ring for hands and for power. */
  growSteel: "growSteel(300) wn bp2700q.9 lp6000 d10 p.26 x2/60 + bar 494 [.15/170 .09/110 .035/60] + bar 392 [.2/235 .11/150 .04/80] @60",
  growBody: "growBody(280) pn bp1500q.8 d10 p.4 x2/60 + tri 440>415/40 lp2000 e1/150 p.26 + tri 349>330/40 lp2000 e1/215 p.32 @60",
  /** The verdict: two low struck notes, a falling fifth. A draw, the clock at its end: the lower one alone. */
  verdict: "verdict(1000) bar R*0.75 [.13/480 .05/200] + sin R*1.5 e2/340 p.14 + sin R*2.25 e2/160 p.05 + pn bp900q.8 d14 p.25 + bar R*0.5 [.12/740 .06/280] @250 + sin R e2/620 p.2 @250 + sin R*1.5 e2/300 p.07 @250 + pn bp800q.8 d16 p.28 @250",
  note: "note(750) bar R*0.5 [.12/740 .06/280] + sin R e2/620 p.2 + sin R*1.5 e2/300 p.07 + pn bp800q.8 d16 p.28",
  /** The classic opening's card and its count, the clock's last seconds, a round. */
  count: "count(70) wn bp1800q1 lp5000 d7 p.3 + sin 523>494/30 e1/68 p.3",
  /** A power that stays on: a low bed of air, held. */
  bed: "bed(held) pn bp520q.8 a5/.2 e80/100/.9/120h p1",
} as const;
export type FlStruckMark = keyof typeof FL_STRUCK_MARKS;

/** One row of the set: its name, its text and the pitch H it is measured and played at. */
export interface FlStruckRow {
  key: string;
  role: string;
  text: string;
  h: number;
}

/** Every row of the set (for the trims, the levels and the tests). */
export function flStruckRows(): FlStruckRow[] {
  const out: FlStruckRow[] = [];
  for (const material of FL_STRUCK_MATERIALS) {
    for (const weight of FL_STRUCK_WEIGHTS) {
      for (let v = 0; v < FL_STRUCK_VARIANTS; v++) {
        for (const form of [1, 2, 3] as const) out.push({ key: `${material}.${v + 1}.${form}`, role: weight, text: flStruckBlow(material, weight, v, form), h: flStruckPitch(material, form) });
      }
    }
  }
  for (const [key, text] of Object.entries(FL_STRUCK_MOVES)) out.push({ key: "move", role: key, text, h: 440 });
  for (const [key, text] of Object.entries(FL_STRUCK_MARKS)) out.push({ key: "mark", role: key, text, h: 440 });
  return out;
}
