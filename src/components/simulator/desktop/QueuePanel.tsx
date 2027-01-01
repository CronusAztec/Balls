"use client";

import { useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { DesktopApi, VideoCodec } from "@/lib/desktop/contract";
import { VIDEO_CODECS } from "@/lib/desktop/contract";
import { OUTPUT_PRESETS, QUEUE_FPS_RANGE, QUEUE_RESOLUTIONS, chipQueueFps, commitQueueFps, queueFpsChips, type OutputPreset } from "@/lib/desktop/presets"; // (--- uncap-all --- (review fix) a typed frame rate: QUEUE_FPS_RANGE, queueFpsChips; --- insights --- (review fix) commitQueueFps, chipQueueFps)
import { MAX_QUEUE_JOBS, expandBatch, queueSummary, type BatchClipSource, type QueueJob } from "@/lib/desktop/renderQueue";
import NumberField from "../NumberField"; // --- review fix (uncap-all) ---
import { planSource, seedSource } from "@/lib/desktop/queueSources";
import { linkJobSettings, parseBatchList, randomSeeds, resolveLinkSettings } from "@/lib/recording/batch";
import { loadBotState } from "@/lib/bot/store";
import { SITE_NAME } from "@/lib/site";
import type { RenderQueueApi } from "./useRenderQueue";
import type { DesktopPageHooks } from "./pageHooks";
import { Bar, Card, Chip, Segment, Segments, dangerBtn, errorText, formatBytes, formatSeconds, ghostBtn, GroupLabel, inputClass, primaryBtn, rowBtn } from "./ui";
import WatermarkBadge, { FreeClipsLine } from "@/components/billing/WatermarkBadge"; // --- free-watermark --- (was the paywall's lock: the queue renders for everyone, watermarked without Pro)
import ScoreChip from "./ScoreChip"; // --- insights --- (C6) a job's playbook score: a plan's from the start, a link's once it is rendered

/*
 * --- desktop-exe --- The Render queue panel: build a batch – the page's setup with a list of seeds (or share links, or N
 * random seeds), or the viral bot's last plan – times the resolutions, frame rates, codecs and output presets picked, and
 * work through it on the GPU into the output folder: per job its progress, Cancel, Retry, order; Start / Pause, Cancel all,
 * Retry failed, Clear finished; after a crash or restart the queue offers to resume.
 * --- uncap-all --- (review fix) The frame rates: the 30 and 60 chips and the shared number field beside them, which adds any
 * other rate from 30 up as a chip of its own (the queue renders any rate the page's fast export takes, `queueFps()`).
 * --- insights --- (review fix) Its arrow keys edit the rate it added instead of adding one per press (`commitQueueFps()`).
 * --- insights --- (review fix) It goes with no slider: a rate past 60 is no warning, and the line under it (a typed rate is
 * added, from 30 up) is its description.
 * --- insights --- (C6) A job shows its playbook score (ScoreChip.tsx): a plan's and the AI's from the start (the AI's its
 * plan's estimate, scored again on its run once rendered), a link's or the page's setup's once it is rendered (the score of
 * its run, useRenderQueue.ts).
 */

type SourceKind = "seeds" | "random" | "bot";

/**
 * --- review fix (uncap-all) --- The random-seed count: the shared number field, from 1 with no upper limit of its own (it
 * was 100); the queue itself holds at most `MAX_QUEUE_JOBS` jobs (its memory-safety ceiling: the jobs live in memory and in
 * the journal), so at most that many seeds are drawn and a count past it says so.
 */
const RANDOM_COUNT_RANGE = { min: 1, max: 100, step: 1 } as const;

export default function QueuePanel({ bridge, queue, page, folder, onFolder }: { bridge: DesktopApi; queue: RenderQueueApi; page: DesktopPageHooks; folder: string; onFolder: (folder: string) => void }) {
  const t = useTranslations("Desktop");
  const [source, setSource] = useState<SourceKind>("seeds");
  const [list, setList] = useState("");
  const [count, setCount] = useState(3);
  const [resolutions, setResolutions] = useState<string[]>([page.settings.recordingResolution]);
  const [fps, setFps] = useState<number[]>([60]); // --- uncap-all --- (review fix) (any rate from 30 up, not only 30 and 60)
  const [fieldFps, setFieldFps] = useState<number | null>(null); // --- insights --- (review fix) the rate the number field added: its arrow keys edit it
  const fpsHintId = useId(); // --- insights --- (review fix) the line that says what the field does, read as its description
  const [codecs, setCodecs] = useState<VideoCodec[]>(["h264"]);
  const [presets, setPresets] = useState<OutputPreset[]>(["native"]);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const parsed = useMemo(() => parseBatchList(list), [list]);
  const summary = queueSummary(queue.state);
  const toggle = <T,>(values: T[], value: T, set: (v: T[]) => void) => set(values.includes(value) ? (values.length > 1 ? values.filter((v) => v !== value) : values) : [...values, value]);

  const add = async () => {
    setAdding(true);
    setMessage(null);
    try {
      const clips: BatchClipSource[] = [];
      if (source === "bot") {
        const plan = loadBotState().plan;
        if (!plan || plan.clips.length === 0) throw new Error(t("queueNoBotPlan"));
        clips.push(...plan.clips.map(planSource));
      } else if (source === "random") {
        for (const seed of randomSeeds(Math.min(count, MAX_QUEUE_JOBS))) clips.push(seedSource(page.settings, seed, undefined, page.modeQuestion(page.settings)));
      } else {
        if (parsed.entries.length === 0) clips.push(seedSource(page.settings, page.pageSeed(), undefined, page.modeQuestion(page.settings)));
        for (const entry of parsed.entries) {
          if (entry.link) {
            const r = await resolveLinkSettings(entry.link);
            if (!r.ok) continue;
            const settings = linkJobSettings(r.settings, page.settings);
            clips.push(seedSource(settings, entry.seed ?? randomSeeds(1)[0], { kind: "link", link: entry.link }, page.modeQuestion(settings)));
          } else clips.push(seedSource(page.settings, entry.seed ?? randomSeeds(1)[0], undefined, page.modeQuestion(page.settings)));
        }
      }
      const specs = expandBatch(clips, { resolutions, fps, codecs, presets });
      const added = queue.add(specs);
      setMessage(t("queueAdded", { count: added }));
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setAdding(false);
    }
  };

  // --- ai-cut --- a done job whose TikTok cut is being made reads "Cutting for TikTok" and shows the cut's bar (no status of its own)
  const cuttingJob = (job: QueueJob) => queue.cutting?.jobId === job.id;
  const statusText = (job: QueueJob) => (cuttingJob(job) ? t("jobCutting") : t(`status.${job.status}`));
  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-x-8 gap-y-5" data-testid="desktop-queue" data-queue-count={queue.state.jobs.length} data-queue-running={queue.state.running ? "true" : "false"}>
      <div className="xl:col-span-2 space-y-5">
        <Card title={t("queueAddTitle")}>
          <Segments label={t("queueAddTitle")}>
            {(["seeds", "random", "bot"] as const).map((k) => (
              <Segment key={k} on={source === k} onClick={() => setSource(k)} testId={`queue-source-${k}`}>
                {t(`queueSource.${k}`)}
              </Segment>
            ))}
          </Segments>
          {source === "seeds" && (
            <>
              <textarea className={`${inputClass} w-full h-20 num`} value={list} onChange={(e) => setList(e.target.value)} placeholder={t("queueListPlaceholder")} aria-label={t("queueListLabel")} data-testid="queue-list" />
              <p className="text-xs text-ink-3">
                {parsed.entries.length ? t("queueListCount", { count: parsed.entries.length }) : t("queueListEmpty")}
                {parsed.invalidLines.length > 0 && <span className="text-warn"> · {t("queueListInvalid", { lines: parsed.invalidLines.join(", ") })}</span>}
              </p>
            </>
          )}
          {source === "random" && (
            <div className="space-y-1">
              <label className="flex items-center gap-2 text-sm text-ink-2">
                {t("queueRandomCount")}
                <NumberField value={count} onCommit={setCount} label={t("queueRandomCount")} range={RANDOM_COUNT_RANGE} rules={{ min: RANDOM_COUNT_RANGE.min, integer: true }} settingKey="queueRandomCount" testId="queue-random-count" />
              </label>
              {count > MAX_QUEUE_JOBS && <p className="text-xs text-warn">{t("queueRandomCeiling", { max: MAX_QUEUE_JOBS })}</p>}
            </div>
          )}
          {source === "bot" && <p className="text-xs text-ink-3">{t("queueBotHint")}</p>}
          <div className="space-y-2">
            <GroupLabel>{t("queueResolutions")}</GroupLabel>
            <div className="flex gap-2 flex-wrap">
              {QUEUE_RESOLUTIONS.map((r) => (
                <Chip key={r} on={resolutions.includes(r)} onClick={() => toggle(resolutions, r, setResolutions)}>
                  {r}
                </Chip>
              ))}
            </div>
            <GroupLabel>{t("queueFps")}</GroupLabel>
            <div className="flex gap-2 flex-wrap items-center">
              {queueFpsChips(fps).map((f) => (
                <Chip
                  key={f}
                  on={fps.includes(f)}
                  onClick={() => {
                    toggle(fps, f, setFps);
                    setFieldFps(chipQueueFps({ picked: fps, field: fieldFps }, f)); // --- insights --- (review fix) the chip takes the rate over
                  }}
                >
                  {f} fps
                </Chip>
              ))}
              {/* --- uncap-all --- (review fix) any other rate (from 30 up: 45, 120, 59.94…), typed: it joins the picked ones
                  (--- insights --- (review fix) and an arrow step edits the rate the field added, rather than adding another) */}
              <NumberField
                value={fps[fps.length - 1]}
                onCommit={(v, how) => {
                  const next = commitQueueFps({ picked: fps, field: fieldFps }, v, how ?? "typed");
                  setFps(next.picked);
                  setFieldFps(next.field);
                }}
                label={t("queueFps")}
                range={QUEUE_FPS_RANGE}
                rules={{ min: QUEUE_FPS_RANGE.min }}
                settingKey="queueFps"
                testId="queue-fps"
                describedBy={fpsHintId}
                sliderless
              />
            </div>
            <p id={fpsHintId} className="text-xs text-ink-3">{t("queueFpsTyped")}</p>
            <GroupLabel>{t("queueCodecs")}</GroupLabel>
            <div className="flex gap-2 flex-wrap">
              {VIDEO_CODECS.map((c) => (
                <Chip key={c} on={codecs.includes(c)} onClick={() => toggle(codecs, c, setCodecs)}>
                  {t(`codec.${c}`)}
                </Chip>
              ))}
            </div>
            <GroupLabel>{t("queuePresets")}</GroupLabel>
            <div className="flex gap-2 flex-wrap">
              {OUTPUT_PRESETS.map((p) => (
                <Chip key={p} on={presets.includes(p)} onClick={() => toggle(presets, p, setPresets)} testId={`queue-preset-${p}`}>
                  {t(`preset.${p}`)}
                </Chip>
              ))}
            </div>
          </div>
          <button type="button" className={`${ghostBtn} w-full`} disabled={adding} onClick={() => void add()} data-testid="queue-add">
            {adding ? "…" : t("queueAdd")}
            <WatermarkBadge quiet /* --- free-watermark --- */ />
          </button>
          <FreeClipsLine />
          {message && <p className="text-sm text-ink-2" data-testid="queue-message">{message}</p>}
        </Card>
        <Card title={t("queueFolderTitle")}>
          <p className="text-sm text-ink-2 break-all" data-testid="queue-folder">{folder || t("queueFolderDefault", { siteName: SITE_NAME }) /* --- review fix (docs-consistency) --- */}</p>
          <div className="flex gap-2">
            <button
              type="button"
              className={ghostBtn}
              onClick={() =>
                void bridge.dialogs.pickFolder().then((f) => {
                  if (f) onFolder(f);
                })
              }
            >
              {t("queueFolderPick")}
            </button>
            <button type="button" className={ghostBtn} onClick={() => void bridge.library.openFolder()}>
              {t("queueFolderOpen")}
            </button>
          </div>
        </Card>
      </div>
      <div className="xl:col-span-3">
        <Card
          title={t("queueTitle", { done: summary.done, total: summary.total })}
          testId="queue-jobs"
          actions={
            <>
              {queue.state.running ? (
                <button type="button" className={ghostBtn} onClick={queue.pause} data-testid="queue-pause">
                  {t("queuePause")}
                </button>
              ) : (
                <button type="button" className={primaryBtn} disabled={summary.queued === 0} onClick={queue.start} data-testid="queue-start">
                  {t("queueStart")}
                  <WatermarkBadge quiet /* --- free-watermark --- */ />
                </button>
              )}
              <button type="button" className={ghostBtn} disabled={summary.failed === 0} onClick={queue.retryAllFailed}>
                {t("queueRetryFailed")}
              </button>
              <button type="button" className={ghostBtn} onClick={queue.clearDone}>
                {t("queueClearFinished")}
              </button>
              <button type="button" className={dangerBtn} disabled={summary.queued + summary.active === 0 && !queue.cutting /* --- ai-cut --- */} onClick={queue.cancelAll}>
                {t("queueCancelAll")}
              </button>
            </>
          }
        >
          {queue.resumable !== null && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-line py-2 text-sm" data-testid="queue-resume">
              <span className="flex-1 text-ink">{t("queueResume", { count: queue.resumable })}</span>
              <button type="button" className={ghostBtn} onClick={queue.start}>
                {t("queueResumeButton")}
              </button>
              <button type="button" className={rowBtn} onClick={queue.dismissResume}>
                {t("queueResumeLater")}
              </button>
            </div>
          )}
          {summary.total > 0 && <Bar value={summary.progress} />}
          {queue.state.jobs.length === 0 ? (
            <p className="border-t border-line py-4 text-sm text-ink-3">{t("queueEmpty")}</p>
          ) : (
            <ul className="divide-y divide-line max-h-[28rem] overflow-y-auto border-y border-line pr-1">
              {queue.state.jobs.map((job) => (
                <li key={job.id} className="py-2 space-y-1" data-queue-job={job.name} data-queue-status={job.status}>
                  <div className="flex items-center gap-3 text-sm">
                    <span className="font-medium text-ink truncate flex-1" title={job.name}>
                      {job.name}
                    </span>
                    <span className="text-ink-3 whitespace-nowrap">
                      {job.preset === "native" ? `${job.resolution} · ${job.fps}` : t(`preset.${job.preset}`)} · {job.codec.toUpperCase()}
                    </span>
                    {job.cut && (
                      <span className="text-ink whitespace-nowrap" data-testid="job-cut" /* --- ai-cut --- */>
                        {t("jobCut")}
                      </span>
                    )}
                    <span className={`whitespace-nowrap ${job.status === "failed" ? "text-danger" : job.status === "rendering" || job.status === "encoding" || cuttingJob(job) ? "text-ink" : "text-ink-2"}`}>{statusText(job)}</span>
                  </div>
                  <ScoreChip genes={job.meta.genes} testId="job-score" /* --- insights --- (C6) */ />
                  {(job.status === "rendering" || job.status === "encoding") && <Bar value={job.progress} />}
                  {cuttingJob(job) && <Bar value={queue.cutting?.progress ?? 0} /* --- ai-cut --- */ />}
                  {job.error && <p className="text-xs text-danger break-words">{job.error}</p>}
                  {job.resumed && job.status === "queued" && <p className="text-xs text-ink">{t("queueResumedJob")}</p>}
                  {job.output && (
                    <p className="text-xs text-ink-3 truncate" title={job.output.path}>
                      {formatBytes(job.output.bytes)} · {formatSeconds(job.output.durationSec)}
                      {job.output.encoder ? ` · ${job.output.encoder}` : ""} · {job.output.path}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-x-4">
                    {(job.status === "queued" || job.status === "rendering" || job.status === "encoding" || cuttingJob(job) /* --- ai-cut --- stops the cut, the clip stays */) && (
                      // --- cut-cancel --- the cut's file is made and being saved: the same button says so, aria-disabled with no click (the focus stays)
                      <button type="button" className={rowBtn} aria-disabled={(cuttingJob(job) && queue.cutting?.saving) || undefined} onClick={cuttingJob(job) && queue.cutting?.saving ? undefined : () => queue.cancel(job.id)} data-testid="job-cancel">
                        {cuttingJob(job) && queue.cutting?.saving ? t("jobSaving") : t("jobCancel")}
                      </button>
                    )}
                    {(job.status === "failed" || job.status === "cancelled") && (
                      <button type="button" className={rowBtn} onClick={() => queue.retry(job.id)} data-testid="job-retry">
                        {t("jobRetry")}
                      </button>
                    )}
                    {job.status === "queued" && (
                      <>
                        <button type="button" className={rowBtn} onClick={() => queue.move(job.id, -1)} aria-label={t("jobUp")}>
                          ↑
                        </button>
                        <button type="button" className={rowBtn} onClick={() => queue.move(job.id, 1)} aria-label={t("jobDown")}>
                          ↓
                        </button>
                      </>
                    )}
                    {job.status !== "rendering" && job.status !== "encoding" && !cuttingJob(job) && (
                      <button type="button" className={rowBtn} onClick={() => queue.remove(job.id)}>
                        {t("jobRemove")}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {page.busy && queue.state.running && <p className="text-xs text-warn">{t("queueWaitingForPage")}</p>}
        </Card>
      </div>
    </div>
  );
}
