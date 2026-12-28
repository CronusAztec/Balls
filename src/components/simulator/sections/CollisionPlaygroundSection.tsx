"use client";

import Tooltip from "../Tooltip";
import { Searchable, Slider, Toggle, onBtn, type Matcher, type Translate } from "../ControlPrimitives";
import { RANGES, type SimulatorSettings } from "@/lib/settings";
import { COLLIDE_CONTAINERS, collideBodyCount, collideSettingsOf, resolveCollideSettings, type CollideContainer } from "@/lib/physics/modes/collide"; // (--- unlimited-sizes --- the ring's bodies as the run builds them)

export interface CollisionPlaygroundSectionProps {
  t: Translate;
  search: string;
  matches: Matcher;
  settings: SimulatorSettings;
  update: (patch: Partial<SimulatorSettings>) => void;
}

/** Search keys of the controls rendered here (added to SECTION_KEYS.ball in Controls.tsx so the search box finds them). */
export const COLLISION_PLAYGROUND_KEYS = ["cpCount", "cpSizeSpread", "cpContainer", "cpGravity", "cpRestitution", "cpSquishy", "cpSyncStart", "cpAntiCollisionAt", "cpRing", "cpRingCount" /* --- unlimited-sizes --- */, "cpPourAt", "cpPulse" /* --- collide-pour --- */];

const CONTAINER_OPTIONS: Record<CollideContainer, { labelKey: string }> = {
  circle: { labelKey: "cpContainerCircle" },
  box: { labelKey: "cpContainerBox" },
};

const pick = (active: boolean) => `px-1 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${active ? onBtn : "border border-line-strong text-ink-2 hover:border-ink hover:text-ink"}`;
const pct = (v: number) => `${Math.round(100 * v)}%`;

/**
 * "Collision playground" controls of the Collision Playground mode, shown in the Mode row while the mode is active
 * (and in the Ball section while the settings search is in use): orb count and size spread, container, gravity,
 * restitution, and the squishy / sync start / anti-collision / lollipop ring variants. The values live in
 * SimulatorSettings like everything else; Simulator.tsx forwards them to the engine (see
 * lib/physics/modes/collide.ts) and restarts the playground when they change.
 */
export default function CollisionPlaygroundSection({ t, search, matches, settings: s, update }: CollisionPlaygroundSectionProps) {
  // --- unlimited-sizes --- the bodies the run builds: on the ring, at most its Bodies on the Ring (36 by default)
  const run = resolveCollideSettings(collideSettingsOf(s));
  const onRing = collideBodyCount(run);
  return (
    <div className="space-y-3 pt-2" data-testid="collision-playground">
      {!search && (
        <div className="space-y-1">
          <p className="text-sm font-medium text-ink-3">{t("cpTitle")}</p>
          <p className="text-xs text-ink-3 leading-relaxed">{t("cpDesc")}</p>
        </div>
      )}
      <Slider
        t={t}
        search={search}
        matches={matches}
        labelKey="cpCount"
        tipKey="cpCountTip"
        value={s.cpCount}
        range={RANGES.cpCount}
        onChange={(v) => update({ cpCount: v })}
        display={run.ring && onRing < run.count ? t("cpCountOnRing", { count: onRing }) : String(s.cpCount)}
      />
      <Slider t={t} search={search} matches={matches} labelKey="cpSizeSpread" tipKey="cpSizeSpreadTip" value={s.cpSizeSpread} range={RANGES.cpSizeSpread} onChange={(v) => update({ cpSizeSpread: v })} display={pct(s.cpSizeSpread)} />
      {(!s.cpRing || !!search) && (
        <Searchable search={search} matches={matches} labelKey="cpContainer">
          <div className="space-y-2">
            <label className="text-sm font-medium text-ink-2">
              {t("cpContainer")}
              <Tooltip text={t("cpContainerTip")} />
            </label>
            <div className="grid grid-cols-2 gap-1" role="group" aria-label={t("cpContainer")}>
              {COLLIDE_CONTAINERS.map((container) => (
                <button type="button" key={container} onClick={() => update({ cpContainer: container })} aria-pressed={s.cpContainer === container} className={pick(s.cpContainer === container)}>
                  {t(CONTAINER_OPTIONS[container].labelKey)}
                </button>
              ))}
            </div>
          </div>
        </Searchable>
      )}
      <Slider t={t} search={search} matches={matches} labelKey="cpGravity" tipKey="cpGravityTip" value={s.cpGravity} range={RANGES.cpGravity} onChange={(v) => update({ cpGravity: v })} display={pct(s.cpGravity)} />
      <Slider t={t} search={search} matches={matches} labelKey="cpRestitution" tipKey="cpRestitutionTip" value={s.cpRestitution} range={RANGES.cpRestitution} onChange={(v) => update({ cpRestitution: v })} display={s.cpRestitution.toFixed(2)} />
      <Searchable search={search} matches={matches} labelKey="cpSquishy">
        <Toggle t={t} labelKey="cpSquishy" tipKey="cpSquishyTip" value={s.cpSquishy} onChange={(v) => update({ cpSquishy: v })} />
      </Searchable>
      <Searchable search={search} matches={matches} labelKey="cpSyncStart">
        <Toggle t={t} labelKey="cpSyncStart" tipKey="cpSyncStartTip" value={s.cpSyncStart} onChange={(v) => update({ cpSyncStart: v })} />
      </Searchable>
      <Slider
        t={t}
        search={search}
        matches={matches}
        labelKey="cpAntiCollisionAt"
        tipKey="cpAntiCollisionAtTip"
        value={s.cpAntiCollisionAt}
        range={RANGES.cpAntiCollisionAt}
        onChange={(v) => update({ cpAntiCollisionAt: v })}
        display={s.cpAntiCollisionAt === 0 ? t("cpAntiOff") : `${s.cpAntiCollisionAt}s`}
      />
      {/* --- collide-pour --- the jar's finale (not on the ring) and the notes on the beat */}
      {(!s.cpRing || search) && (
        <Slider t={t} search={search} matches={matches} labelKey="cpPourAt" tipKey="cpPourAtTip" value={s.cpPourAt} range={RANGES.cpPourAt} onChange={(v) => update({ cpPourAt: v })} display={s.cpPourAt === 0 ? t("cpAntiOff") : `${s.cpPourAt}s`} />
      )}
      <Searchable search={search} matches={matches} labelKey="cpPulse">
        <Toggle t={t} labelKey="cpPulse" tipKey="cpPulseTip" value={s.cpPulse} onChange={(v) => update({ cpPulse: v })} />
      </Searchable>
      <Searchable search={search} matches={matches} labelKey="cpRing">
        <Toggle t={t} labelKey="cpRing" tipKey="cpRingTip" value={s.cpRing} onChange={(v) => update({ cpRing: v })} />
      </Searchable>
      {/* --- unlimited-sizes --- the ring's bodies (36 by default, the old RING_MAX_BODIES) */}
      {(s.cpRing || search) && <Slider t={t} search={search} matches={matches} labelKey="cpRingCount" tipKey="cpRingCountTip" value={s.cpRingCount} range={RANGES.cpRingCount} onChange={(v) => update({ cpRingCount: v })} display={String(s.cpRingCount)} />}
    </div>
  );
}
