"use client";

import { useId, useState } from "react";
import { useLocale, useMessages, useTranslations } from "next-intl";
import { withPageNumbers } from "@/lib/pageNumbers"; // --- plate-redesign --- (seconds in the page's own way)
import Tooltip from "../Tooltip";
import { DottedFacts, ProgressLine, rowBtn, Searchable, selectClass, switchButton, SwitchTrack, segBox, segCell, SliderRow, type Matcher, type Translate } from "../ControlPrimitives";
import { buttonClass } from "@/components/ui/Button"; // --- plate-redesign ---
import { CLIP_CEILING } from "@/lib/uncap"; // --- unlimited-sizes --- (the wide track of a clip count ends at its ceiling)
import { BOT_FAMILIES, BOT_PLATFORMS, ENDING_CHOICES, LENGTH_BUCKETS, recipeById, type BotFamily, type EndingChoice, type LengthBucket } from "@/lib/bot/playbook";
import type { ClipPlan } from "@/lib/bot/planner";
import { BOT_COUNT_RANGE, botLookLine, chosenTemplate, endingSelect, lengthSelect, lookSwitched, panelLook, platformSwitched, templateChoices, templateSwitched } from "@/lib/bot/store";
import { reasonValues, type BotCopy } from "@/lib/bot/copy"; // --- insights --- (a countdown by its name, not its code)
import { TEMPLATE_FORMAT_IDS, TEMPLATE_FORMATS, endingsAlternate, templateById, templateNameOf } from "@/lib/bot/templates"; // --- bot-templates ---
import type { ModeId } from "@/lib/physics/types";
import { captionToPaste, modeNameKey } from "@/lib/bot/output"; // --- bot-templates --- (studio2 review round 2, 25: the key the files name a mode by)
import { oneTemplateRepeated } from "@/lib/bot/output"; // --- honest-notes ---
import type { BotClarity, BotPanelProps } from "../useViralBot";
import WatermarkBadge, { FreeClipsLine } from "@/components/billing/WatermarkBadge"; // --- free-watermark --- (was the paywall's lock: everyone renders, watermarked without Pro)

export type { BotPanelProps } from "../useViralBot";

/*
 * --- viral-bot --- The "Viral video bot" block at the end of the Recording section: platform, clip count, series, length
 * and ending; "Plan clips" (a fresh set with these filters) and "Today's plan" (the day's own plan of every series, the same
 * all day – --- bot-templates --- in the look the Simple switch picks: the CLI and the scheduled job plan the day's rotation in the
 * bot look, studio round 1, 5); the planned clips with their recipe, hook, mode, seed, length, ending and score, "why this
 * clip", Open in simulator, Re-roll and Copy caption; "Render all" through the batch renderer into a ZIP. The page side
 * is components/simulator/useViralBot.ts, the planner lib/bot/planner.ts.
 *
 * --- bot-templates --- Two more controls: the Template choice ("Plan clips" plans one ready template, lib/bot/templates.ts,
 * listed as "{Mode name} · {Format name}" and grouped by format, the series' own – the battle family's only under All series
 * and Battle, where the bot offers it; Auto keeps the daily rotation exactly) and the Simple switch (the Simple look for the
 * clips of both buttons: off by default for Auto, today's look, and – --- bot-templates --- studio2 review round 1, 21 – on for a
 * chosen template, whose own look it is: lib/bot/store.ts panelLook; turned off, a template's clips take the bot look). "Why this clip" adds the clip's Simple score and the crew's clarity lines
 * (lib/bot/clarityLines.ts), checked when it is opened and kept in memory only – for a clip in the Simple look, whose rules they
 * are; a clip in the bot's own look gets one line that says so (studio round 1, 3: every one of them read Busy beside its ticks).
 *
 * --- bot-templates --- (studio2 review round 2) The Template choice lists only the templates that plan a length the platform takes
 * (Fight League's bracket, long only, is not offered on Shorts), and a platform it does not plan for goes back to Auto
 * (store.ts platformSwitched); beside a chosen template the Length and Ending selects offer only what it plays, showing what it
 * plans, with one line that says so (lengthSelect, endingSelect: 34 of the 45 ready templates cannot be long and 34 end one way),
 * and the note under the plan says the endings alternate only where they do. A bot-look clip's line says to plan again when the
 * Simple switch is on already: the switch changes the next plan, not the one on screen.
 */

/** Search keys of the block (added to SECTION_KEYS.recording in Controls.tsx; the label is in the Controls namespace). */
export const BOT_KEYS = ["viralBot"];

function modeLabel(t: Translate, mode: ModeId): string {
  const key = modeNameKey(mode); // --- bot-templates --- (studio2 review round 2, 25: output.ts botModeNames reads the same key)
  return t.has(key) ? t(key) : mode;
}

// --- bot-templates --- the clarity lines of "Why this clip": the Simple score, then each gate (a failed one says why)
function ClarityLines({ lines, b }: { lines: BotClarity | null; b: Translate }) {
  const state = lines === null || lines === "checking" ? "checking" : lines === "failed" ? "failed" : "done";
  return (
    <div className="mt-1.5 border-t border-line pt-1.5" data-bot-clarity={state} data-bot-simple={typeof lines === "object" && lines ? lines.simple : undefined}>
      {/* (one status line: "Checking…", then the Simple score – what a screen reader hears when the check ends) */}
      <p role="status" className={`text-xs tabular-nums ${state === "done" ? "font-medium text-ink-2" : state === "failed" ? "text-warn" : "text-ink-3"}`}>
        {typeof lines === "object" && lines ? b("crew.simple", { score: lines.simple, band: b(`crew.bands.${lines.band}`) }) : b(state === "failed" ? "crew.failed" : "crew.checking")}
      </p>
      {typeof lines === "object" && lines && (
        <>
          <ul className="mt-1 space-y-0.5">
            {lines.gates.map((g) => {
              const why = !g.ok && b.has(`crew.problems.${g.key}`) ? b(`crew.problems.${g.key}`, g.values) : "";
              return (
                <li key={g.id} className="flex gap-1.5 text-xs leading-snug" data-bot-gate={g.id} data-bot-gate-ok={g.ok ? "1" : "0"}>
                  {/* --- plate-redesign --- the verdict as a word: a gate that fails in the full ink, one that passes in the third */}
                  <span className={g.ok ? "text-ink-3" : "font-medium text-ink"}>{b(g.ok ? "crew.ok" : "crew.notOk")}:</span>
                  <span className="flex-1 text-ink-2">
                    {why ? <span className="text-ink-3">{b(`crew.gates.${g.name}`)}:</span> : b(`crew.gates.${g.name}`)} {why && <span data-bot-gate-why="">{why}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
// --- end bot-templates ---

function ClipRow({ clip, t, b, bot, botCopy }: { clip: ClipPlan; t: Translate; b: Translate; bot: BotPanelProps; botCopy: BotCopy }) {
  const [copied, setCopied] = useState(false);
  const recipe = recipeById(clip.recipe);
  const template = templateById(clip.template); // --- bot-templates --- ("{Mode name} · {Format name}": its mode named already)
  const name = template ? templateNameOf(template, botCopy, modeLabel(t, template.mode)) : recipe ? b(`recipes.${recipe.copyKey}.name`) : clip.recipe;
  const busy = !!bot.planning || !!bot.rerolling || bot.render.status === "running";
  // --- bot-templates --- (studio round 1, 3: the clarity lines are the Simple look's; studio2 review round 2, 5: a bot-look clip's one
  // line asks to plan again where the Simple switch is on already – the switch changes the next plan, not the one on screen)
  const lookLine = botLookLine(clip, bot.options);
  const judged = lookLine === null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(captionToPaste(clip)); // --- post-kit --- (the words of the clip's caption file: five hashtags on TikTok and Reels)
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };
  return (
    <li className="space-y-1.5 py-3 text-xs" data-bot-clip={clip.id} data-bot-recipe={clip.recipe} data-bot-score={clip.score} data-bot-ending={clip.ending} data-bot-seed={clip.seed} data-bot-template={clip.template} data-bot-look={clip.look ?? "bot"}>
      <div className="flex items-start gap-2">
        <span className="num w-5 shrink-0 text-sm text-ink-3">{clip.index}</span>
        <div className="flex-1 min-w-0">
          {/* --- bot-templates --- (studio round 1, 6) a template's name wraps to a second line, never cut: at phone width a Mode Lab
              game's name ("Laboratorium trybów · Gra z laboratorium · Wyścig przez kołki") lost the game, the one part that differs */}
          <div className={`text-sm text-ink font-medium ${template ? "line-clamp-2 break-words" : "truncate"}`} title={name} data-bot-name="">
            {name} {!template && <span className="text-ink-3 font-normal">· {modeLabel(t, clip.mode)}</span>}
          </div>
          <div className="truncate text-ink-2" title={clip.hook}>
            “{clip.hook}”
          </div>
        </div>
        <span className="num shrink-0 text-xs text-ink-2" title={b("score")} aria-label={`${b("score")} ${clip.score}`}>
          {b("score")} <span className="text-md font-semibold text-ink">{clip.score}</span>
        </span>
      </div>
      <div className="pl-7 text-xs text-ink-2 tabular-nums">
        <DottedFacts facts={[b("seed", { seed: clip.seed }), b("length", { sec: clip.timing.clipSec.toFixed(1) }), b(`endings.${clip.ending}`), b(`payoffTypes.${clip.payoff.type}`), clip.post.time]} />
      </div>
      {!clip.timing.found && <p className="pl-7 text-xs text-warn">{b("closest")}</p>}
      <details className="pl-7" onToggle={(e) => e.currentTarget.open && judged && bot.onClarity(clip.id) /* --- bot-templates --- */}>
        <summary className="cursor-pointer text-sm text-ink-2 select-none hover:text-ink [@media(pointer:coarse)]:py-3">{b("why")}</summary>
        <ul className="mt-1 space-y-0.5">
          {clip.reasons.map((r) => (
            <li key={r.id} className="flex gap-1.5 text-xs leading-snug" data-bot-reason={r.id}>
              <span className="flex-1 text-ink-2">
                <span className="text-ink-3">{b(`checklist.${r.id}`)}:</span> {b(`reasons.${r.key}`, reasonValues(r.values, (path) => (b.has(path) ? b(path) : "")))}
              </span>
              <span className={`num ${r.points === r.max ? "text-ink-3" : "text-ink"}`}>
                {r.points}/{r.max}
              </span>
            </li>
          ))}
        </ul>
        {judged ? (
          <ClarityLines lines={bot.clarity(clip)} b={b} /* --- bot-templates --- */ />
        ) : (
          // --- bot-templates --- (studio round 1, 3) the bot's own look: one neutral line, no verdict of the Simple look's rules –
          // (studio2 review round 2, 5) with the Simple switch on already, to plan again: the switch changes the next plan only
          <p className="mt-1.5 border-t border-line pt-1.5 text-xs text-ink-3" data-bot-clarity="botLook" data-bot-clarity-line={lookLine}>
            {b(lookLine ?? "crew.botLook")}
          </p>
        )}
      </details>
      <div className="flex flex-wrap gap-x-4 pl-7">
        <button type="button" onClick={() => bot.onOpen(clip.id)} disabled={busy} className={rowBtn}>
          {b("open")}
        </button>
        <button type="button" onClick={() => bot.onReroll(clip.id)} disabled={busy} className={rowBtn}>
          {b("reroll")}
          {bot.rerolling === clip.id ? "…" : ""}
        </button>
        <button type="button" onClick={() => void copy()} className={rowBtn}>
          {copied ? b("copied") : `${b("copyCaption")}`}
        </button>
      </div>
    </li>
  );
}

export default function BotSection({ t, search, matches, bot }: { t: Translate; search: string; matches: Matcher; bot: BotPanelProps }) {
  const b = withPageNumbers(useTranslations("ViralBot"), useLocale());
  const botCopy = (useMessages() as Record<string, unknown>).ViralBot as BotCopy; // --- bot-templates --- (the templates' names, as the studio writes them)
  const simpleIds = { label: useId(), line: useId() }; // --- bot-templates ---
  const o = bot.options;
  const simple = panelLook(o) === "simple"; // --- bot-templates --- (studio2 review round 1, 21: the look both buttons plan in; a template its own Simple one)
  // --- bot-templates --- (studio2 review round 2, 2) the Length and Ending selects as a chosen template plays them
  const lengths = lengthSelect(o);
  const endings = endingSelect(o);
  const narrowed = !!chosenTemplate(o) && (lengths.options.length < 1 + LENGTH_BUCKETS.length || endings.options.length < ENDING_CHOICES.length);
  const plan = bot.plan;
  const rendering = bot.render.status === "running";
  const busy = !!bot.planning || !!bot.rerolling || rendering;
  const status = bot.planning ? "planning" : rendering ? "rendering" : bot.render.status === "done" ? "done" : plan ? "planned" : "idle";
  const canRender = !!plan && plan.clips.length > 0 && !busy && !bot.disabled && bot.supported !== false;

  return (
    <Searchable search={search} matches={matches} labelKey="viralBot">
      <div className="space-y-3 border-t border-line pt-3" data-bot={status} data-bot-clips={plan?.clips.length ?? 0} data-bot-rendered={bot.render.done} data-bot-watermarked={bot.render.watermarked /* --- bot-templates --- the last render's watermarked clips */}>
        <span className="flex items-center text-sm font-medium text-ink-3">
          {t("viralBot")}
          <Tooltip text={t("viralBotTip")} />
        </span>
        <p className="text-xs text-ink-3 leading-snug">{b("intro")}</p>

        <div className={`${segBox} grid grid-cols-3`} role="group" aria-label={b("platform")}>
          {BOT_PLATFORMS.map((p) => (
            <button key={p} type="button" aria-pressed={o.platform === p} disabled={busy} onClick={() => bot.setOptions(platformSwitched(o, p)) /* --- bot-templates --- (studio2 review round 2, 1) */} className={segCell(o.platform === p)}>
              {b(`platforms.${p}`)}
            </button>
          ))}
        </div>

        {/* --- unlimited-sizes --- (a plan renders at most its clips' ceiling: the wide track ends there) */}
        <SliderRow id="bot-count" settingKey="botCount" label={b("count")} value={o.count} range={BOT_COUNT_RANGE} rules={{ min: BOT_COUNT_RANGE.min, integer: true }} onChange={(v) => bot.setOptions({ count: v })} disabled={busy} top={CLIP_CEILING} />

        {/* --- planner-selects --- (round five sweep) one select a row: three abreast in the panel's column cut their chosen
            words at 1280 px in English, Polish and Spanish */}
        <div className="grid grid-cols-1 gap-2">
          <label className="flex flex-col gap-1 text-sm text-ink-2" htmlFor="bot-family">
            {b("family")}
            <select id="bot-family" value={o.family} disabled={busy} onChange={(e) => bot.setOptions({ family: e.target.value as BotFamily | "all" })} className={`${selectClass}`}>
              <option value="all">{b("familyAll")}</option>
              {BOT_FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {b(`families.${f}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-ink-2" htmlFor="bot-bucket">
            {b("bucket")}
            <select id="bot-bucket" value={lengths.value} disabled={busy} onChange={(e) => bot.setOptions({ bucket: e.target.value as LengthBucket | "auto" })} className={`${selectClass}`}>
              {lengths.options.map((k) => (
                <option key={k} value={k}>
                  {b(`buckets.${k}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-ink-2" htmlFor="bot-ending">
            {b("ending")}
            <select id="bot-ending" value={endings.value} disabled={busy} onChange={(e) => bot.setOptions({ ending: e.target.value as EndingChoice })} className={`${selectClass}`}>
              {endings.options.map((k) => (
                <option key={k} value={k}>
                  {b(`endings.${k}`)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* --- bot-templates --- the Template choice (its series' ready templates, by format) and the Simple switch */}
        <label className="flex flex-col gap-1 text-sm text-ink-2" htmlFor="bot-template">
          {b("template")}
          <select id="bot-template" value={chosenTemplate(o) ?? "auto"} disabled={busy} onChange={(e) => bot.setOptions(templateSwitched(o, e.target.value === "auto" ? undefined : e.target.value))} className={`${selectClass} w-full min-w-0`}>
            <option value="auto">{b("templateAuto")}</option>
            {TEMPLATE_FORMAT_IDS.map((f) => {
              const list = templateChoices(o.family, o.platform /* --- bot-templates --- (studio2 review round 2, 1) */).filter((x) => x.format.id === f);
              return list.length === 0 ? null : (
                <optgroup key={f} label={b(`formats.${TEMPLATE_FORMATS[f].copyKey}.name`)}>
                  {list.map((x) => (
                    <option key={x.id} value={x.id}>
                      {templateNameOf(x, botCopy, modeLabel(t, x.mode))}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </label>
        {/* --- bot-templates --- (studio2 review round 2, 2) the selects above offer only what the chosen template plays */}
        {narrowed && (
          <p className="text-xs text-ink-3 leading-snug" data-bot-template-fits="">
            {b("templateFits")}
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 text-xs leading-snug">
            <span id={simpleIds.label} className="block text-md text-ink-2">
              {b("simpleLook")}
            </span>
            <span id={simpleIds.line} className="block text-ink-3">
              {b("looks.simple.line")}
            </span>
          </span>
          {/* the panel's switch (ControlPrimitives' Toggle): --- plate-redesign --- the house switch, no ON / OFF word */}
          <button
            type="button"
            role="switch"
            aria-checked={simple}
            aria-labelledby={simpleIds.label}
            aria-describedby={simpleIds.line}
            disabled={busy}
            onClick={() => bot.setOptions(lookSwitched(o))}
            // Space toggles a focused switch (the page's own Space, pause and resume, waits on the window for any other key)
            onKeyDown={(e) => {
              if (e.key === " ") e.stopPropagation();
            }}
            data-bot-simple-switch=""
            className={`${switchButton} disabled:cursor-not-allowed disabled:opacity-40`}
          >
            <SwitchTrack on={simple} />
          </button>
        </div>
        {/* --- end bot-templates --- */}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={bot.onPlan} disabled={busy} className={buttonClass({ wrap: true })}>
            {b("planClips")}
          </button>
          <button type="button" onClick={bot.onToday} disabled={busy} className={buttonClass({ wrap: true })}>
            {b("today")}
          </button>
        </div>

        {bot.planning && (
          <div className="flex items-center justify-between gap-2 text-sm text-ink-2" role="status">
            <span className="tabular-nums">{b("planning", { current: bot.planning.current, total: bot.planning.total, seeds: bot.planning.seeds })}</span>
            <button type="button" onClick={bot.onCancel} className={rowBtn}>
              {b("cancel")}
            </button>
          </div>
        )}

        {!plan && !bot.planning && <p className="text-xs text-ink-3 leading-snug">{b("empty")}</p>}

        {plan && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-sm text-ink-2">
              <span>{b("planFor", { count: plan.clips.length, date: plan.date, platform: b(`platforms.${plan.platform}`) })}</span>
              <button type="button" onClick={bot.onClear} disabled={busy} className={rowBtn}>
                {b("clear")}
              </button>
            </div>
            {bot.worldChanged && <p className="text-xs text-warn leading-snug">{b("worldChanged")}</p>}
            {/* --- tone-sweep --- (round five M1.1) whose score it is, once above the list rather than under every clip's */}
            <p className="text-xs text-ink-3 leading-snug" data-testid="bot-score-note">{b("scoreNote")}</p>
            <ol className="max-h-[28rem] divide-y divide-line overflow-y-auto border-y border-line pr-1 custom-scrollbar" aria-label={b("title")}>
              {plan.clips.map((clip) => (
                <ClipRow key={clip.id} clip={clip} t={t} b={b} bot={bot} botCopy={botCopy} />
              ))}
            </ol>
            {/* --- bot-templates --- (studio2 review round 2, 2) "Endings alternate" only where they do (templates.ts endingsAlternate):
                never a chosen ending, nor a template's one ending */}
            <p className="text-xs text-ink-3 leading-snug" data-bot-notes={endingsAlternate(plan.clips) ? "alternate" : "trial"}>
              {b(endingsAlternate(plan.clips) ? "notes" : "notesTrial")}
            </p>
            {/* --- honest-notes --- what the times in the rows are, and, over a plan of one template, what its sameness can cost: the rule is
                YouTube's, so a plan for another platform says when it applies */}
            <p className="text-xs text-ink-3 leading-snug" data-bot-times-note="">
              {b("timesNote")}
            </p>
            {oneTemplateRepeated(plan.clips) && (
              <p className="text-xs text-ink-2 leading-snug" data-bot-same-template="">
                {b(plan.platform === "shorts" ? "sameTemplate" : "sameTemplateElsewhere")}
              </p>
            )}
            <button type="button" onClick={bot.onRenderAll} disabled={!canRender} className={buttonClass({ block: true, wrap: true })}>
              {b("renderAll")}
              <WatermarkBadge quiet /* --- free-watermark --- */ />
            </button>
            <FreeClipsLine />
            {rendering && (
              <div className="space-y-1.5" role="status">
                <div className="flex items-center justify-between gap-2 text-sm text-ink-2">
                  <span className="tabular-nums">{b("rendering", { current: bot.renderCurrent, total: bot.render.total })}</span>
                  <button type="button" onClick={bot.onStop} className={rowBtn}>
                    {b("stop")}
                  </button>
                </div>
                {bot.renderProgress !== null && (
                  <ProgressLine pct={Math.round(100 * bot.renderProgress)} />
                )}
              </div>
            )}
            {bot.render.status === "done" && <p className="text-sm text-ink leading-snug">{b("renderDone", { done: bot.render.done, total: bot.render.total })}</p>}
            {bot.render.status === "failed" && <p className="text-xs text-danger leading-snug">{b("renderFailed")}</p>}
            {bot.supported === false && <p className="text-xs text-warn leading-snug">{b("unsupported")}</p>}
            {bot.disabled && !busy && <p className="text-xs text-ink-3 leading-snug" data-testid={bot.splitRace ? "bot-split-race" : undefined}>{b(bot.splitRace ? "splitRace" : "busy")}</p>}{/* --- split-screen --- */}
          </div>
        )}
      </div>
    </Searchable>
  );
}
