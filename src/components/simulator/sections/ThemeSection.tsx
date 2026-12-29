"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Tooltip from "../Tooltip";
import { dropZone, Searchable, Slider, segBox, segCell, ColorRow, type Matcher, type Translate } from "../ControlPrimitives";
import { RANGES, type SimulatorSettings } from "@/lib/settings";
import { HOUSE_THEME_ID } from "@/lib/clipLook"; // --- plate-redesign ---
import { spectrumPatch } from "@/lib/studioLooks"; // --- plate-redesign ---
import { BACKGROUND_TYPES, PARTICLE_STYLES, THEMES, isThemeIntact, normalizeHexColor, themeById, themePatch, type BackgroundType, type ParticleStyle, type Theme } from "@/lib/themes";

import { IconClose, IconUpload } from "@/components/ui/icons"; // --- site-redesign ---
/** The background picture uploaded in this session (a data: URL kept in memory, like the ball image). */
export interface ThemeImageInfo {
  name: string;
  url: string;
}

/** The page's side of the background picture: what is loaded and how to change it. */
export interface ThemeImageProps {
  image: ThemeImageInfo | null;
  onUpload: (file: File) => void;
  onRemove: () => void;
}

export interface ThemeSectionProps {
  t: Translate;
  search: string;
  matches: Matcher;
  settings: SimulatorSettings;
  update: (patch: Partial<SimulatorSettings>) => void;
  image: ThemeImageProps;
}

/** Search keys of the controls rendered here (added to SECTION_KEYS.visual in Controls.tsx). */
export const THEME_KEYS = ["theme", "themeBackground", "themeBgDim", "themeParticles", "themeTrail"];

const BACKGROUND_LABELS: Record<BackgroundType, string> = { solid: "themeBgSolid", gradient: "themeBgGradient", image: "themeBgImage" };
const PARTICLE_LABELS: Record<ParticleStyle, [string, string]> = {
  confetti: ["🎊", "themeParticleConfetti"],
  sparks: ["✨", "themeParticleSparks"],
  petals: ["🌸", "themeParticlePetals"],
  pixels: ["👾", "themeParticlePixels"],
  bubbles: ["🫧", "themeParticleBubbles"],
};

export function backgroundCss(type: "solid" | "gradient", colors: readonly string[]): string {
  return type === "gradient" ? `linear-gradient(to bottom, ${colors[0]}, ${colors[1]})` : colors[0];
}

/** The ring of a look whose walls are the rainbow's. */
export const RAINBOW_RING: CSSProperties = { background: "conic-gradient(#f43f5e, #facc15, #4ade80, #22d3ee, #818cf8, #f43f5e)", WebkitMask: "radial-gradient(circle, transparent 11px, #000 12px)", mask: "radial-gradient(circle, transparent 11px, #000 12px)" };

/** The house look's theme (--- plate-redesign --- the start look: the picker's first card). */
const HOUSE_THEME = themeById(HOUSE_THEME_ID)!;

/** A small preview of a look: the background, a ring in the wall colour and the two balls (`glow`: a look that is not drawn flat). */
export function Swatch({ background, ring, ball, ball2, className = "h-10", glow = false }: { background: string; ring: CSSProperties; ball: string; ball2: string; className?: string; glow?: boolean }) {
  return (
    <span className={`relative block w-full overflow-hidden border border-line ${className}`} style={{ background }} aria-hidden="true">
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full" style={ring} />
      <span className="absolute left-1/2 top-1/2 -translate-x-[3px] -translate-y-[5px] w-2 h-2 rounded-full" style={{ background: ball, ...(glow ? { boxShadow: `0 0 4px ${ball}` } : {}) }} />
      <span className="absolute left-1/2 top-1/2 translate-x-[2px] translate-y-[1px] w-1.5 h-1.5 rounded-full" style={{ background: ball2 }} />
    </span>
  );
}

function ThemeCard({ label, selected, edited, onClick, children }: { label: string; selected: boolean; edited: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      className={`flex flex-col items-stretch gap-1 p-1 rounded-md border transition-colors cursor-pointer ${selected ? (edited ? "border-dashed border-ink" : "border-ink bg-surface-2") : "border-transparent hover:border-line-strong"}`}
    >
      {children}
      {/* --- one-name --- (round two, C5) a name takes a second line rather than an ellipsis ("Zachód słońca" on the first
          screen's cards); a word too long for a line of its own still breaks rather than spill past the card */}
      <span className={`text-xs leading-tight line-clamp-2 break-words ${selected ? "font-semibold text-ink" : "text-ink-2"}`}>{label}</span>
    </button>
  );
}

/**
 * --- panel-basics --- The theme cards with their heading: the first block of the Visual section, and the starter block's
 * (Controls.tsx) too, so a look is one click away on the first screen.
 */
export function ThemeCards({ t, search, matches, settings: s, update }: Omit<ThemeSectionProps, "image">) {
  const intact = isThemeIntact(s);
  const edited = !!themeById(s.themeId) && !intact;
  const pickTheme = (theme: Theme) => update(themePatch(theme, s));
  const pickSpectrum = () => update(spectrumPatch(s)); // --- plate-redesign --- the mode's own colours; the start look is Plate
  // (--- plate-redesign --- the house look is drawn flat, so its card is too)
  const themeCard = (theme: Theme) => {
    const glow = theme !== HOUSE_THEME;
    return (
      <ThemeCard key={theme.id} label={t(theme.nameKey)} selected={s.themeId === theme.id} edited={s.themeId === theme.id && edited} onClick={() => pickTheme(theme)}>
        <Swatch background={backgroundCss(theme.background.type, theme.background.colors)} ring={{ border: `2px solid ${theme.circleColor}`, ...(glow ? { boxShadow: `0 0 6px ${theme.circleColor}66` } : {}) }} ball={theme.ballColor} ball2={theme.ballColor2} glow={glow} />
      </ThemeCard>
    );
  };
  return (
    <Searchable search={search} matches={matches} labelKey="theme">
      <div className="space-y-2" data-testid="theme-section">
        <label className="text-md text-ink-2 flex items-center justify-between gap-2">
          <span>
            {t("theme")}
            <Tooltip text={t("themeTip")} />
          </span>
          {edited && <span className="text-xs font-normal text-ink-3 truncate" data-testid="theme-edited">{t("themeEdited")}</span>}
        </label>
        <div className="grid grid-cols-4 gap-1" role="group" aria-label={t("theme")}>
          {/* --- plate-redesign --- the house look first (the start look), then the mode's own colours, then the other themes */}
          {themeCard(HOUSE_THEME)}
          <ThemeCard label={t("themeDefault")} selected={!s.themeId} edited={false} onClick={pickSpectrum}>
            <Swatch background="#0a0a0a" ring={RAINBOW_RING} ball="#ffffff" ball2="#ff3366" glow />
          </ThemeCard>
          {THEMES.filter((theme) => theme !== HOUSE_THEME).map(themeCard)}
        </div>
      </div>
    </Searchable>
  );
}

/**
 * "Theme" block at the top of the Visual section: the theme cards (one click merges a curated palette into
 * the settings – see lib/themes.ts), the background (solid, gradient or an uploaded picture with its dim), the
 * particle style of the bursts and the colour-trail colours. Everything stays individually editable; the
 * drawing lives in themeRenderer.ts and the particle bursts in lib/physics/particleStyles.ts.
 */
export default function ThemeSection({ t, search, matches, settings: s, update, image }: ThemeSectionProps) {
  const [drag, setDrag] = useState(false);
  const colors = s.backgroundColors;
  const setColor = (i: 0 | 1, value: string) => update({ backgroundColors: i === 0 ? [value, colors[1]] : [colors[0], value] });
  const customTrail = s.trailColors.length === 2;
  const showTrail = (s.showTrails && s.colorTrail) || !!search;
  const hex = (value: string) => normalizeHexColor(value) ?? "#ffffff";

  return (
    <>
      <ThemeCards t={t} search={search} matches={matches} settings={s} update={update} />

      <Searchable search={search} matches={matches} labelKey="themeBackground">
        <div className="space-y-2">
          <label className="flex items-center text-md text-ink-2">
            {t("themeBackground")}
            <Tooltip text={t("themeBackgroundTip")} />
          </label>
          <div className={`${segBox} flex`} role="group" aria-label={t("themeBackground")}>
            {BACKGROUND_TYPES.map((type) => (
              <button
                type="button"
                key={type}
                onClick={() => update({ backgroundType: type })}
                aria-pressed={s.backgroundType === type}
                className={`flex-1 ${segCell(s.backgroundType === type)}`}
              >
                {t(BACKGROUND_LABELS[type])}
              </button>
            ))}
          </div>
          {s.backgroundType === "solid" && <ColorRow label={t("themeBgColor")} value={hex(colors[0])} onChange={(v) => setColor(0, v)} />}
          {s.backgroundType === "gradient" && (
            <div>
              <ColorRow label={t("themeBgTop")} value={hex(colors[0])} onChange={(v) => setColor(0, v)} />
              <ColorRow label={t("themeBgBottom")} value={hex(colors[1])} onChange={(v) => setColor(1, v)} />
            </div>
          )}
          {s.backgroundType === "image" &&
            (image.image ? (
              <div className="flex items-center gap-3 px-3 py-2 rounded border border-line" data-testid="theme-bg-image">
                <div className="flex-shrink-0 rounded-md" style={{ width: 48, height: 32, backgroundImage: `url(${image.image.url})`, backgroundSize: "cover", backgroundPosition: "center" }} aria-hidden="true" />
                <p className="flex-1 min-w-0 text-sm text-ink truncate" title={image.image.name}>
                  {image.image.name}
                </p>
                <button type="button" onClick={image.onRemove} aria-label={t("themeBgRemove")} title={t("themeBgRemove")} className="text-ink-3 hover:text-danger transition-colors text-sm cursor-pointer px-1">
                  <IconClose size={14} />
                </button>
              </div>
            ) : (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) image.onUpload(file);
                }}
                className={dropZone(drag)}
              >
                <IconUpload size={16} className="shrink-0 text-ink-3" />
                <span className="font-semibold">{drag ? t("themeBgDrop") : t("themeBgChoose")}</span>
                <input
                  id="theme-bg-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      image.onUpload(file);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
            ))}
          {s.backgroundType === "image" && <p className="text-xs text-ink-3 leading-relaxed">{t("themeBgImageNote")}</p>}
        </div>
      </Searchable>
      {(s.backgroundType === "image" || !!search) && (
        <Slider t={t} search={search} matches={matches} labelKey="themeBgDim" tipKey="themeBgDimTip" value={s.backgroundDim} range={RANGES.backgroundDim} onChange={(v) => update({ backgroundDim: v })} display={`${Math.round(s.backgroundDim * 100)}%`} />
      )}

      <Searchable search={search} matches={matches} labelKey="themeParticles">
        <div className="space-y-2">
          <label className="flex items-center text-md text-ink-2">
            {t("themeParticles")}
            <Tooltip text={t("themeParticlesTip")} />
          </label>
          <div className={`${segBox} grid grid-cols-5`} role="group" aria-label={t("themeParticles")}>
            {PARTICLE_STYLES.map((style) => (
              <button
                type="button"
                key={style}
                onClick={() => update({ particleStyle: style })}
                aria-pressed={s.particleStyle === style}
                aria-label={t(PARTICLE_LABELS[style][1])}
                title={t(PARTICLE_LABELS[style][1])}
                className={`flex flex-col items-center gap-0.5 ${segCell(s.particleStyle === style)}`}
              >
                <span className="text-base leading-none" aria-hidden="true">
                  {PARTICLE_LABELS[style][0]}
                </span>
                <span className="truncate max-w-full">{t(PARTICLE_LABELS[style][1])}</span>
              </button>
            ))}
          </div>
        </div>
      </Searchable>

      {showTrail && (
        <Searchable search={search} matches={matches} labelKey="themeTrail">
          <div className="space-y-2">
            {/* --- review fix (ui-i18n) --- the buttons wrap under a long label (es "Colores del rastro") on a narrow panel */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center text-md text-ink-2">
                {t("themeTrail")}
                <Tooltip text={t("themeTrailTip")} />
              </label>
              <div className={`${segBox} flex`} role="group" aria-label={t("themeTrail")}>
                <button
                  type="button"
                  onClick={() => update({ trailColors: [] })}
                  aria-pressed={!customTrail}
                  className={segCell(!customTrail)}
                >
                  {t("themeTrailRainbow")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!customTrail) update({ trailColors: [hex(s.ballColor), hex(s.circleColor)] });
                  }}
                  aria-pressed={customTrail}
                  className={segCell(customTrail)}
                >
                  {t("themeTrailCustom")}
                </button>
              </div>
            </div>
            {customTrail && (
              <div>
                <ColorRow label={t("themeTrailStart")} value={hex(s.trailColors[0])} onChange={(v) => update({ trailColors: [v, s.trailColors[1]] })} />
                <ColorRow label={t("themeTrailEnd")} value={hex(s.trailColors[1])} onChange={(v) => update({ trailColors: [s.trailColors[0], v] })} />
              </div>
            )}
          </div>
        </Searchable>
      )}
      {!search && <div className="border-b border-line/60" />}
    </>
  );
}
