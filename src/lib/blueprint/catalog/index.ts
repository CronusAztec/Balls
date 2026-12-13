/*
 * --- blueprint --- The built-in Blueprints: catalog entries in the compact form a link carries (every one sanitizes with no
 * note and is 'playable' on the check's seeds – tests/blueprintCheck.test.ts). Mode Lab (P4) offers them by id
 * (`?mode=blueprint&blp=<id>`); new ones arrive as data, approved by the owner.
 * --- lab-lastin-spawn --- Approved: Last One In (lastIn), by the owner on 13 Dec 2026 (D13), with its start apart and aimed in
 * (M3-F1, round four: its spawners at `scatter`).
 * --- blueprint-catalog-m23 --- Added for the owner's area (a), new games (round four M2.3), to be confirmed at review: Wake
 * the Sleepers (sleepers) and Bar Jump (barJump), approved with the plan's recommendations on 13 Dec 2026. Both are box games
 * that take no trigonometry, so Node and Chromium play the same run of a seed.
 */
import { sanitizeBlueprint } from "../sanitize";
import type { Blueprint } from "../schema";
import { barJump } from "./barJump"; // --- blueprint-catalog-m23 ---
import { conquer } from "./conquer";
import { growEscape } from "./growEscape";
import { hatchery } from "./hatchery";
import { hotPotato } from "./hotPotato"; // --- blueprint-catalog-c2 ---
import { lastIn } from "./lastIn"; // --- blueprint-catalog-m3 ---
import { plinkoRace } from "./plinkoRace";
import { ringBreaker } from "./ringBreaker";
import { sleepers } from "./sleepers"; // --- blueprint-catalog-m23 ---
import { thinIce } from "./thinIce"; // --- blueprint-catalog-c2 ---
import { tierClimb } from "./tierClimb";

/** The catalog's ids, in the order Mode Lab lists them. */
export const BLUEPRINT_CATALOG_IDS = ["hatchery", "ringBreaker", "conquer", "tierClimb", "plinkoRace", "growEscape", "thinIce", "hotPotato", "lastIn", "sleepers", "barJump"] as const;
export type BlueprintCatalogId = (typeof BLUEPRINT_CATALOG_IDS)[number];

/** Each entry's spec, as written (the compact form). */
export const BLUEPRINT_CATALOG: Readonly<Record<BlueprintCatalogId, unknown>> = { hatchery, ringBreaker, conquer, tierClimb, plinkoRace, growEscape, thinIce, hotPotato, lastIn, sleepers, barJump };

export function isBlueprintCatalogId(value: unknown): value is BlueprintCatalogId {
  return typeof value === "string" && (BLUEPRINT_CATALOG_IDS as readonly string[]).includes(value);
}

/** A catalog entry resolved (sanitizeBlueprint of its spec). */
export function catalogBlueprint(id: BlueprintCatalogId): Blueprint {
  return sanitizeBlueprint(BLUEPRINT_CATALOG[id]).blueprint;
}
