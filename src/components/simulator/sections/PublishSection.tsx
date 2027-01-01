"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocale, useMessages, useTranslations } from "next-intl";
import { withPageNumbers } from "@/lib/pageNumbers"; // --- plate-redesign --- (seconds in the page's own way)
import Tooltip from "../Tooltip";
import { DottedFacts, ProgressLine, fileLabel, rowBtn, rowIconBtn, selectClass, tabWord, type Matcher, type Translate } from "../ControlPrimitives";
import { buttonClass } from "@/components/ui/Button"; // --- plate-redesign ---
import type { BotPanelProps } from "../useViralBot";
import type { BotCopy } from "@/lib/bot/copy";
import { composePost, copyPartsFor, editDraft, emptyDraft, fieldsFor, hasOverrides, resetPlatform, type CopyPart, type Counter, type DraftField, type PublishDraft } from "@/lib/publish/caption"; // --- copy-words --- (copyPartsFor)
import { clipLoopCaptionContext, loopCaption, type LoopCaptionContext } from "@/lib/publish/loopCaption"; // --- loop-foundation --- · --- low-findings --- (clipLoopCaptionContext)
import type { PublishClip } from "@/lib/publish/clips";
import { accountViews, getPublishController, sendPlan, type AccountView, type PublishSnapshot, type SendItem } from "@/lib/publish/controller";
import { coverFileName, coverPicture } from "@/lib/publish/cover"; // --- post-kit ---
import { postNotes, tiktokMarkNote } from "@/lib/publish/notes"; // --- post-kit ---
import { defaultDraft, madeClipWords, type ClipWords } from "@/lib/publish/copy"; // --- words-from-clip --- (madeClipWords)
import { FEW_HASHTAG_PLATFORMS, POST_RULES, PUBLISH_PLATFORMS, VISIBILITIES, type PublishPlatform, type Visibility } from "@/lib/publish/platforms";
import { errorWords, type ErrorPlace } from "@/lib/publish/errorWords"; // --- own-words-first ---
import ErrorWords from "../ErrorWords"; // --- own-words-first ---
import { copyText, downloadBlob } from "@/lib/publish/share"; // --- copy-words --- · --- post-kit --- (downloadBlob)
import { SITE_NAME, pageUrl /* --- sourced-guide --- */ } from "@/lib/site";
import { getDesktop, isDesktopApp } from "@/lib/desktop/bridge"; // --- desktop-exe --- · --- clip-editor --- (getDesktop: in the Windows app the cut is saved to the Library)
import { gate } from "@/lib/billing/unlock"; // --- paywall-gate --- Publish sends videos: a Pro feature (a free visitor gets the Unlock dialog)
import LockBadge from "@/components/billing/LockBadge"; // --- paywall-gate ---
import Dialog from "@/components/ui/Dialog"; // --- user-accounts ---
import AccountPanel from "@/components/account/AccountPanel"; // --- user-accounts ---
import { useAccountHint } from "@/lib/account/hint"; // --- user-accounts ---

import { IconChevronDown, IconClose, IconVideo } from "@/components/ui/icons"; // --- site-redesign ---
import ClipEditorDialog from "../clipEditor/ClipEditorDialog"; // --- clip-editor ---
import { cutFileSpec } from "@/lib/clipEdit/propose"; // --- cut-reedit ---
import { notifyLibraryChanged } from "@/lib/desktop/libraryChanged"; // --- cut-reedit --- a cut saved here refreshes the open Library
/*
 * --- social-publish --- The "Publish" block of the Recording section (after the Viral video bot block): the clip to send
 * (the last recording, fast export, batch or bot clip, or a picked file), its words per platform with the platforms'
 * limits, the connected TikTok, Instagram and YouTube accounts – several per platform – and "Send to selected", which
 * sends the clip to every ticked account in one click; the quick-share buttons that need no set-up; the relay profiles
 * and the YouTube app set-up; the recent sends. The state lives in lib/publish/controller.ts.
 */

/** Search keys of the block (added to SECTION_KEYS.recording in Controls.tsx; the labels are in the Controls namespace). */
export const PUBLISH_KEYS = ["publish", "publishAccounts", "publishQuickShare"];

const PLATFORM_NAMES: Record<PublishPlatform, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };
// --- plate-redesign --- one family: outlined buttons for what the block does, text links for what a row can do, no solid one
// (the stage beside it holds it) and no colour but for a state in words
const outBtn = buttonClass({ size: "sm", wrap: true });
const inputClass = "w-full rounded-md border border-line-strong bg-transparent px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-3 hover:border-ink focus:border-ink [@media(pointer:coarse)]:min-h-11";
const summaryClass = "flex min-h-9 cursor-pointer items-center text-md text-ink-2 select-none marker:content-none hover:text-ink [@media(pointer:coarse)]:min-h-11";

function modeLabel(t: Translate, mode: string | null): string | null {
  if (!mode) return null;
  const key = `mode${mode.charAt(0).toUpperCase()}${mode.slice(1)}`;
  return t.has(key) ? t(key) : mode;
}

/**
 * --- lab-stage-name --- (round four follow-ups) What a clip is called: a clip of a Mode Lab game by the game's own name
 * (Blueprints.<game>.name: "Bar Jump", where the card and the drafts said "Mode Lab"), any other clip by its mode, as before.
 * `mode`: the mode named for a clip without a game (the loop-style draft names its context's).
 */
function clipLabel(t: Translate, games: Translate, clip: Pick<PublishClip, "mode" | "game">, mode: string | null = clip.mode): string | null {
  return clip.game && games.has(`${clip.game}.name`) ? games(`${clip.game}.name`) : modeLabel(t, mode);
}

/**
 * --- words-from-clip --- The line a hand-made clip's caption opens with: its Mode Lab game's one-line description, else its
 * mode's (Modes.<mode>.description, the mode card's own line). Null for a clip with no mode: a picked file.
 */
function clipDescription(modes: Translate, games: Translate, clip: Pick<PublishClip, "mode" | "game">): string | null {
  if (clip.game && games.has(`${clip.game}.description`)) return games(`${clip.game}.description`);
  return clip.mode && modes.has(`${clip.mode}.description`) ? modes(`${clip.mode}.description`) : null;
}

/** --- own-words-first --- An error in our own words (`Publish.errors`), with the service's text under "Error details". `wrap` puts the sentence in a longer one. */
function PublishError({ p, code, raw, place, platform, wrap, testId }: { p: Translate; code: string | null | undefined; raw: string | null | undefined; place: ErrorPlace; platform?: PublishPlatform; wrap?: (own: string) => string; testId?: string }) {
  const { key, detail } = errorWords((k) => p.has(k), code, raw, place);
  const own = p(key, platform ? { platform: PLATFORM_NAMES[platform] } : undefined);
  return <ErrorWords own={wrap ? wrap(own) : own} detail={detail === own ? null : detail} label={p("errorDetails")} testId={testId} />;
}

const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0);

function Avatar({ src, name, platform }: { src: string | null; name: string; platform: PublishPlatform }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" referrerPolicy="no-referrer" className="size-6 object-cover shrink-0 bg-surface-3" />;
  }
  return (
    <span aria-hidden="true" className="size-6 shrink-0 bg-surface-3 text-xs flex items-center justify-center text-ink">
      {name.trim().charAt(0).toUpperCase() || PLATFORM_NAMES[platform].charAt(0)}
    </span>
  );
}

function CounterBadge({ c, p, advised }: { c: Counter; p: Translate; advised?: number /* --- post-kit --- (fewer than the limit: the number shown, a warning past it) */ }) {
  return (
    <span className={`tabular-nums ${c.over ? "text-danger font-medium" : (advised ? c.used > advised : c.used > 0.9 * c.max) ? "text-warn" : "text-ink-3"}`} data-publish-counter={c.id} data-over={c.over ? "1" : "0"}>
      {p(`counters.${c.id}`, { used: c.used, max: advised ?? c.max })}
    </span>
  );
}

function ClipCard({ s, clip, p, t, games }: { s: PublishSnapshot; clip: PublishClip | null; p: Translate; t: Translate; games: Translate /* --- lab-stage-name --- */ }) {
  const c = getPublishController();
  const thumb = clip ? s.thumbs[clip.id] : null;
  const [editing, setEditing] = useState<PublishClip | null>(null); // --- clip-editor ---
  const desktop = getDesktop();
  // --- post-kit --- Save cover picture: a frame of the finished file (lib/publish/cover.ts), so a free clip's has its watermark
  const [cover, setCover] = useState<{ id: string; state: "busy" | "failed" } | null>(null);
  const coverState = clip && cover?.id === clip.id ? cover.state : null;
  const saveCover = async (x: PublishClip) => {
    setCover({ id: x.id, state: "busy" });
    const picture = await coverPicture(x).catch(() => null);
    const saved = !!picture && downloadBlob({ document }, picture, coverFileName(x.name));
    setCover((now) => (now?.id !== x.id ? now : saved ? null : { id: x.id, state: "failed" }));
  };
  return (
    <div className="space-y-2">
      {/* --- cut-reedit --- a cut (the editor's, the queue's, a Library cut) opens as it is: the whole file, nothing added again.
          A Library item's cut is saved under its job (`<job>-cut`) with its copy, as the Library's own Edit for TikTok does,
          and the Desktop group's open Library reads it at once (notifyLibraryChanged) */}
      {editing && <ClipEditorDialog source={{ blob: editing.blob, name: editing.name, mode: editing.mode, game: editing.game /* --- lab-stage-name --- (the cut is named as its clip is) */, seed: editing.seed, botClipId: editing.botClipId, loopCaption: editing.loopCaption /* --- low-findings --- the cut keeps the bot's copy and the run's loop words */, cutFile: editing.cutFile, fanMadeBurned: editing.fanMadeBurned /* --- badge-safe --- */ }} initialSpec={editing.cutFile ? cutFileSpec(editing.durationSec) : undefined} onClose={() => setEditing(null)} beats={editing.beats ?? null /* --- cut-keeps-ending --- */} desktop={desktop ? { bridge: desktop, meta: editing.library ?? undefined, onSaved: notifyLibraryChanged } : null} kit={editing /* --- post-kit --- */} />}
      {clip ? (
        <div className="flex items-start gap-3 border-y border-line py-3" data-publish-clip-source={clip.source} data-publish-clip-name={clip.name}>
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt={p("thumbAlt")} className="aspect-[9/16] w-14 shrink-0 border border-line bg-black object-cover" />
          ) : (
            <span aria-hidden="true" className="flex aspect-[9/16] w-14 shrink-0 items-center justify-center border border-line">
              <IconVideo size={18} className="text-ink-3" />
            </span>
          )}
          <div className="flex-1 min-w-0 text-xs">
            <div className="truncate text-sm font-medium text-ink" title={clip.name}>
              {clip.name}
            </div>
            <div className="text-xs text-ink-2">
              <DottedFacts
                facts={[
                  p(`sources.${clip.source}`),
                  clip.durationSec !== null && p("seconds", { sec: clip.durationSec.toFixed(1) }),
                  p("megabytes", { mb: mb(clip.bytes) }),
                  clipLabel(t, games, clip) && <span data-testid="publish-clip-mode">{clipLabel(t, games, clip) /* --- lab-stage-name --- (a Mode Lab game's own name) */}</span>,
                ]}
              />
            </div>
          {/* --- clip-editor --- the cut for TikTok: start, length, crop-in, hook, end card */}
          <div className="mt-1 flex flex-wrap gap-x-4">
            <button type="button" onClick={() => setEditing(clip)} className={rowBtn} title={p("editClipTip")} data-testid="publish-edit-clip">
              {p("editClip")}
            </button>
            {/* --- post-kit --- */}
            <button type="button" onClick={() => void saveCover(clip)} disabled={coverState === "busy"} className={rowBtn} title={p("saveCoverTip")} data-testid="publish-save-cover">
              {p("saveCover")}
            </button>
          </div>
          {coverState === "failed" && (
            <p className="text-warn leading-snug" role="status" data-testid="publish-cover-failed">
              {p("coverFailed")}
            </p>
          )}
          </div>
          <button type="button" onClick={() => c.removeClip(clip.id)} className={rowIconBtn} aria-label={p("removeClip")} title={p("removeClip")}>
            <IconClose size={14} />
          </button>
        </div>
      ) : (
        <p className="text-xs text-ink-3 leading-snug" data-testid="publish-no-clip">
          {p("noClip")}
        </p>
      )}
      <div className="flex flex-wrap gap-2 items-center">
        {s.clips.length > 1 && (
          <select aria-label={p("pickClip")} value={s.clipId ?? ""} onChange={(e) => c.selectClip(e.target.value)} className={`${selectClass} flex-1 min-w-0`}>
            {s.clips.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {p(`sources.${x.source}`)}
              </option>
            ))}
          </select>
        )}
        <label className={`${outBtn} ${fileLabel}`}>
          {p("chooseFile")}
          <input
            id="publish-file-input"
            type="file"
            accept="video/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) c.addFile(file);
              e.target.value = "";
            }}
          />
        </label>
      </div>
    </div>
  );
}

function CaptionEditor({ s, clip, p, modeName, regenerate, loopStyle }: { s: PublishSnapshot; clip: PublishClip; p: Translate; modeName: string | null /* --- words-from-clip --- */; regenerate: () => void; loopStyle?: () => void /* --- loop-foundation --- */ }) {
  const c = getPublishController();
  const [tab, setTab] = useState<PublishPlatform | "all">("all");
  const draft: PublishDraft = s.drafts[clip.id] ?? emptyDraft();
  const platform = tab === "all" ? null : tab;
  const fields = platform ? fieldsFor(draft, platform) : draft;
  const set = (field: DraftField, value: string) => c.setDraft(clip.id, editDraft(draft, platform, field, value));
  const posts = PUBLISH_PLATFORMS.map((x) => composePost(draft, x));
  const shown = platform ? posts.filter((x) => x.platform === platform) : posts;
  const notes = postNotes(clip, posts, platform); // --- post-kit ---
  // --- copy-words --- The Copy row: the words Send would post, on the clipboard. One button on the All tab (the shared caption
  // and hashtags) and on TikTok's and Instagram's (that platform's post), two on YouTube's (its title, its description). Free:
  // no licence is asked. The line beside the buttons says what was copied, or that the browser refused, for as long as the
  // clipboard holds what the editor shows: an edit, Suggest or another tab takes the line away
  const parts = copyPartsFor(draft, platform);
  const stored = s.drafts[clip.id];
  const [copiedAt, setCopiedAt] = useState<{ id: string; ok: boolean; tab: typeof tab; draft: PublishDraft | undefined } | null>(null);
  const copied = copiedAt && copiedAt.tab === tab && copiedAt.draft === stored ? copiedAt : null;
  const copyId = (part: CopyPart) => (platform === "youtube" ? `youtube-${part.part}` : (platform ?? "all"));
  const copyLabel = (part: CopyPart) => (part.part === "title" ? p("copyTitle") : part.part === "description" ? p("copyDescription") : platform ? p("copyFor", { platform: PLATFORM_NAMES[platform] }) : p("copyAll"));
  const copy = async (part: CopyPart) => {
    setCopiedAt(null);
    const ok = await copyText(navigator, part.text);
    setCopiedAt({ id: copyId(part), ok, tab, draft: stored });
  };
  const copiedLine = !copied ? "" : !copied.ok ? p("copyFailed") : platform && platform !== "youtube" ? p("copied", { platform: PLATFORM_NAMES[platform] }) : p("copiedPart");
  // --- words-from-clip --- Where the first draft's words came from, under the three fields: the clip's own plan (Make me a
  // clip, the bot), or its mode's. A draft written elsewhere says nothing: Loop style, a Library clip's own copy, a file with
  // no mode. The line keeps its height while it is empty, so Suggest and Loop style move nothing under it
  const sourceLine = draft.source === "clip" ? p("wordsFromClip") : draft.source === "mode" && modeName ? p("wordsFromMode", { mode: modeName }) : "";
  return (
    <div className="space-y-2" data-publish-editor={tab}>
      <div className="flex gap-4 overflow-x-auto border-b border-line [scrollbar-width:none]" role="tablist" aria-label={p("wordsTitle")}>
        {(["all", ...PUBLISH_PLATFORMS] as const).map((x) => {
          const over = x !== "all" && !posts.find((y) => y.platform === x)!.ok;
          return (
            <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)} className={`${tabWord(tab === x)}${over ? " text-danger" : ""}`}>
              {x === "all" ? p("tabAll") : PLATFORM_NAMES[x]}
              {x !== "all" && hasOverrides(draft, x) ? " •" : ""}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4">
        <button type="button" onClick={regenerate} className={rowBtn} title={p("regenerateTip")}>
          {p("regenerate")}
        </button>
        {/* --- loop-foundation --- the loop clips' words: a number-led lowercase hook with 🔊, a fact, #satisfying #oddlysatisfying + topic tags */}
        {loopStyle && (
          <button type="button" onClick={loopStyle} className={rowBtn} title={p("loopStyleTip")} data-testid="publish-loop-style">
            {p("loopStyle")}
          </button>
        )}
      </div>
      <label className="block text-sm text-ink-2 space-y-1">
        <span>{p("fieldTitle")}</span>
        <input type="text" value={fields.title} onChange={(e) => set("title", e.target.value)} className={inputClass} data-publish-field="title" />
      </label>
      <label className="block text-sm text-ink-2 space-y-1">
        <span>{p("fieldCaption")}</span>
        <textarea value={fields.caption} onChange={(e) => set("caption", e.target.value)} rows={4} className={`${inputClass} resize-y leading-snug`} data-publish-field="caption" />
      </label>
      <label className="block text-sm text-ink-2 space-y-1">
        <span>{p("fieldHashtags")}</span>
        <input type="text" value={fields.hashtags} onChange={(e) => set("hashtags", e.target.value)} className={inputClass} placeholder={p("hashtagsPlaceholder")} data-publish-field="hashtags" />
      </label>
      {/* --- words-from-clip --- */}
      <p className="min-h-[1.375em] text-xs leading-snug text-ink-3" data-testid="publish-words-source" data-words-source={sourceLine ? draft.source : ""}>
        {sourceLine}
      </p>
      {/* --- copy-words --- the line under the buttons keeps its height while it is empty, so a press moves nothing below it */}
      <div className="space-y-1" data-testid="publish-copy-row">
        <div className="flex flex-wrap gap-1.5">
          {parts.map((part) => (
            <button key={part.part} type="button" onClick={() => void copy(part)} disabled={!part.text} className={outBtn} data-testid={`publish-copy-${copyId(part)}`}>
              {copyLabel(part)}
            </button>
          ))}
        </div>
        <p className={`min-h-[1.375em] text-xs leading-snug ${copied && !copied.ok ? "text-warn" : "text-ink-2"}`} role="status" aria-live="polite" data-testid="publish-copy-status" data-copied={copied?.ok ? copied.id : ""}>
          {copiedLine}
        </p>
      </div>
      {platform && hasOverrides(draft, platform) && (
        <button type="button" onClick={() => c.setDraft(clip.id, resetPlatform(draft, platform))} className={rowBtn}>
          {p("useShared")}
        </button>
      )}
      <ul className="space-y-0.5 text-xs" aria-label={p("limits")}>
        {shown.map((post) => (
          <li key={post.platform} className="flex flex-wrap gap-x-2" data-publish-limits={post.platform}>
            <span className="text-ink-2">
              {PLATFORM_NAMES[post.platform]}
            </span>
            {post.counters.map((ct) => (
              <CounterBadge key={ct.id} c={ct} p={p} advised={ct.id === "hashtags" && FEW_HASHTAG_PLATFORMS.includes(post.platform) ? POST_RULES.hashtags : undefined /* --- post-kit --- */} />
            ))}
          </li>
        ))}
      </ul>
      {/* --- post-kit --- only what applies to this clip and these words (lib/publish/notes.ts); a note stops nothing */}
      {notes.length > 0 && (
        <ul className="space-y-1 text-xs leading-snug text-warn" data-testid="publish-notes">
          {notes.map((note) => (
            <li key={note} data-publish-note={note}>
              {p(`notes.${note}`, { tab: platform ?? "all" }) /* (TikTok's own tab gives TikTok's reason) */}
            </li>
          ))}
        </ul>
      )}
      {platform === null ? <p className="text-xs text-ink-3 leading-snug">{p("sharedNote")}</p> : <p className="text-xs text-ink-3 leading-snug">{p(`platformNote.${platform}`)}</p>}
    </div>
  );
}

function AccountRow({ a, s, p }: { a: AccountView; s: PublishSnapshot; p: Translate }) {
  const c = getPublishController();
  const label = a.handle ? `${a.name} · ${a.handle}` : a.name;
  return (
    <li className="flex min-h-10 items-center gap-2 text-sm" data-publish-account={a.key} data-publish-platform={a.platform} data-publish-via={a.via}>
      <input type="checkbox" checked={a.checked} onChange={(e) => c.toggleAccount(a.key, e.target.checked)} className="size-4 shrink-0 cursor-pointer" aria-label={p("sendTo", { name: label })} disabled={s.sending} />
      <Avatar src={a.avatar} name={a.name} platform={a.platform} />
      <span className="flex-1 min-w-0 truncate text-ink" title={a.note ?? label}>
        {label}
      </span>
      <span className="text-xs text-ink-3 shrink-0">{p(a.via === "relay" ? "viaRelay" : "viaDirect")}</span>
      {a.expired &&
        (a.via === "youtube" ? (
          <button type="button" onClick={() => void c.reauthYouTube(a.key)} className={rowBtn}>
            {p("signInAgain")}
          </button>
        ) : (
          <button type="button" onClick={() => c.connectRelay(a.platform)} className={rowBtn}>
            {p("reconnect")}
          </button>
        ))}
      <button type="button" onClick={() => (a.via === "youtube" ? c.removeYouTube(a.id) : void c.removeRelayAccount(a.id))} className={rowIconBtn} aria-label={p("removeAccount", { name: label })} title={p("removeAccount", { name: label })} disabled={s.sending}>
        <IconClose size={14} />
      </button>
    </li>
  );
}

function Accounts({ s, p, now, inApp }: { s: PublishSnapshot; p: Translate; now: number; inApp: boolean }) {
  const c = getPublishController();
  const accounts = accountViews(s, now);
  const profile = s.stored.relayProfiles.find((x) => x.id === s.relay.profileId) ?? null;
  const relayApps = s.relay.info?.platforms;
  const hasClientId = !!(s.stored.youtubeClientId || s.envClientId);
  const relayButton = (platform: PublishPlatform, label: string) => {
    const missing = !profile ? p("needsRelay") : relayApps && !relayApps[platform] ? p("relayNoApp", { platform: PLATFORM_NAMES[platform] }) : null;
    return (
      <button type="button" onClick={() => c.connectRelay(platform)} disabled={!!missing || !!s.connecting || s.relay.status === "error"} title={missing ?? undefined} className={outBtn} data-publish-connect={`relay-${platform}`}>
        {label}
      </button>
    );
  };
  return (
    <div className="divide-y divide-line border-y border-line" data-publish-accounts={accounts.length}>
      {PUBLISH_PLATFORMS.map((platform) => {
        const list = accounts.filter((a) => a.platform === platform);
        return (
          <div key={platform} className="space-y-1.5 py-2.5" data-publish-group={platform}>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-md text-ink">
                {PLATFORM_NAMES[platform]}
              </span>
              <span className="text-xs text-ink-3">{p("accountCount", { count: list.length })}</span>
              <span className="ml-auto flex flex-wrap gap-2">
                {/* --- desktop-exe --- Google's sign-in needs a web origin it accepts; app:// is not one: in the app YouTube goes through the relay */}
                {platform === "youtube" && !inApp && (
                  <button type="button" onClick={() => void c.connectYouTube()} disabled={!hasClientId || s.youtube.status !== "idle"} title={hasClientId ? undefined : p("needsClientId")} className={outBtn} data-publish-connect="youtube-direct">
                    {s.youtube.status === "idle" ? p("connectGoogle") : p("connecting")}
                  </button>
                )}
                {platform === "youtube" ? (profile && relayApps?.youtube ? relayButton("youtube", p("connectViaRelay")) : null) : relayButton(platform, p("connectPlatform", { platform: PLATFORM_NAMES[platform] }))}
              </span>
            </div>
            {/* --- legal-audit --- under the Connect YouTube control: the YouTube API Services terms, Google's privacy policy and where to revoke access (the same links as the privacy policy's Publishing section) */}
            {platform === "youtube" && !inApp && (
              <p className="text-xs text-ink-3 leading-snug" data-testid="publish-yt-terms">
                {p.rich("ytTerms", {
                  yt: (chunks) => (
                    <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="underline">
                      {chunks}
                    </a>
                  ),
                  google: (chunks) => (
                    <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="underline">
                      {chunks}
                    </a>
                  ),
                  revoke: (chunks) => (
                    <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer" className="underline">
                      {chunks}
                    </a>
                  ),
                })}
              </p>
            )}
            {list.length > 0 && (
              <ul>
                {list.map((a) => (
                  <AccountRow key={a.key} a={a} s={s} p={p} />
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {s.connecting && (
        <div className="flex items-center justify-between gap-2 py-2 text-sm text-ink-2" role="status">
          <span>{p("waitingSignIn", { platform: PLATFORM_NAMES[s.connecting] })}</span>
          <button type="button" onClick={() => c.cancelConnect()} className={rowBtn}>
            {p("cancel")}
          </button>
        </div>
      )}
      {s.connectLink && (
        <p className="py-2 text-xs text-warn">
          {p("popupBlocked")}{" "}
          <a href={s.connectLink} target="_blank" rel="noopener" className="text-link">
            {p("openSignIn")}
          </a>
        </p>
      )}
      {s.youtube.error && (
        <div className="py-2">
          <PublishError p={p} code={s.youtube.code} raw={s.youtube.error} place="youtube" />
        </div>
      )}
      {s.relay.error && (
        <div className="py-2">
          <PublishError p={p} code={s.relay.errorCode} raw={s.relay.error} place="relay" wrap={(error) => p("relayError", { error })} testId="publish-relay-error" />
        </div>
      )}
      {s.relay.status === "loading" && <p className="py-2 text-xs text-ink-3">{p("loadingAccounts")}</p>}
    </div>
  );
}

function SendRow({ item, p }: { item: SendItem; p: Translate }) {
  const c = getPublishController();
  const pct = Math.round(100 * item.progress);
  const tone = item.status === "published" ? "text-ink" : item.status === "failed" ? "text-danger" : item.status === "needsAuth" ? "text-warn" : "text-ink-2";
  return (
    <li className="space-y-1 py-2 text-sm" data-publish-send={item.key} data-publish-status={item.status} data-publish-progress={pct}>
      <div className="flex items-center gap-2">
        <span className="flex-1 min-w-0 truncate text-ink">{item.label}</span>
        <span className={`shrink-0 ${tone}`}>
          {p(`status.${item.status}`)}
          {(item.status === "uploading" || item.status === "processing") && ` ${pct}%`}
        </span>
      </div>
      {(item.status === "uploading" || item.status === "processing" || item.status === "queued") && (
        <ProgressLine pct={pct} label={item.label} />
      )}
      {item.link && (
        <a href={item.link} target="_blank" rel="noopener noreferrer" className="text-link text-sm break-all" data-publish-link={item.key}>
          {p("openPost")} ↗
        </a>
      )}
      {item.note && <p className="text-xs text-warn leading-snug">{item.note === "private" || item.note === "unlisted" ? p(`visibilityNote.${item.note}`) : item.note}</p>}
      {(item.error || item.status === "failed") && <PublishError p={p} code={item.code} raw={item.error} place="send" platform={item.platform} />}
      {item.status === "failed" && (
        <button type="button" onClick={() => gate("publish") && void c.retry(item.key)} /* --- paywall-gate --- */ className={rowBtn}>
          {p("retry")}
        </button>
      )}
      {item.status === "needsAuth" && (
        <button type="button" onClick={() => void c.reauthYouTube(item.key)} className={rowBtn}>
          {p("signInAgain")}
        </button>
      )}
    </li>
  );
}

function RelaySettings({ s, p }: { s: PublishSnapshot; p: Translate }) {
  const c = getPublishController();
  const [form, setForm] = useState({ url: "", key: "", label: "" });
  const [error, setError] = useState<string | null>(null);
  const profiles = s.stored.relayProfiles;
  const save = () => {
    const err = c.saveProfile({ url: form.url || s.envRelayUrl, key: form.key, label: form.label });
    if (err) setError(p(err === "url" ? "relayBadUrl" : "relayNoKey"));
    else {
      setError(null);
      setForm({ url: "", key: "", label: "" });
    }
  };
  return (
    <div className="space-y-2" data-publish-relays={profiles.length}>
      <p className="text-xs text-ink-3 leading-snug">{p("relayIntro")}</p>
      {profiles.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {profiles.map((profile) => {
            const active = profile.id === s.relay.profileId;
            const test = s.test?.profileId === profile.id ? s.test : null;
            return (
              <li key={profile.id} className="space-y-1 py-1.5 text-sm" data-publish-relay={profile.id} data-active={active ? "1" : "0"}>
                <div className="flex items-center gap-2">
                  <input type="radio" name="publish-relay" checked={active} onChange={() => c.selectProfile(profile.id)} className="size-4 shrink-0 cursor-pointer" aria-label={p("useRelay", { label: profile.label })} />
                  <span className="flex-1 min-w-0 truncate text-ink" title={profile.url}>
                    {profile.label} <span className="text-ink-3">· {profile.url.replace(/^https?:\/\//, "")}</span>
                  </span>
                  <button type="button" onClick={() => void c.testProfile(profile.id)} className={rowBtn}>
                    {p("testConnection")}
                  </button>
                  <button type="button" onClick={() => c.removeProfile(profile.id)} className={rowIconBtn} aria-label={p("removeRelay", { label: profile.label })}>
                    <IconClose size={14} />
                  </button>
                </div>
                {test && (
                  <div className={`text-xs leading-snug ${test.ok ? "text-ok" : "text-danger"}`} data-testid="publish-relay-test" data-ok={test.ok ? "1" : "0"}>
                    {test.ok ? <p>{p("testOk", { label: test.label || profile.label, accounts: test.accounts, platforms: test.platforms.map((x) => PLATFORM_NAMES[x]).join(", ") || "–" })}</p> : <PublishError p={p} code={test.code} raw={test.error} place="relay" wrap={(error) => p("testFailed", { error })} />}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="grid grid-cols-1 gap-1.5">
        <input id="publish-relay-url" type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder={s.envRelayUrl || "https://my-relay.onrender.com"} className={inputClass} aria-label={p("relayUrl")} />
        <div className="grid grid-cols-2 gap-1.5">
          <input id="publish-relay-key" type="password" autoComplete="off" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder={p("relayKey")} className={inputClass} aria-label={p("relayKey")} />
          <input id="publish-relay-label" type="text" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder={p("relayLabel")} className={inputClass} aria-label={p("relayLabel")} />
        </div>
        <button type="button" onClick={save} className={outBtn}>
          {p("saveRelay")}
        </button>
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </div>
  );
}

function YouTubeSetup({ s, p }: { s: PublishSnapshot; p: Translate }) {
  const c = getPublishController();
  const [value, setValue] = useState(s.stored.youtubeClientId);
  useEffect(() => setValue(s.stored.youtubeClientId), [s.stored.youtubeClientId]);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-ink-3 leading-snug">{p("ytSetupIntro", { origin })}</p>
      <div className="flex gap-1.5">
        <input id="publish-yt-client" type="text" value={value} onChange={(e) => setValue(e.target.value)} placeholder={s.envClientId || "1234567890-abc.apps.googleusercontent.com"} className={inputClass} aria-label={p("ytClientId")} />
        <button type="button" onClick={() => c.setClientId(value)} className={`${outBtn} shrink-0`}>
          {p("save")}
        </button>
      </div>
      {s.envClientId && !s.stored.youtubeClientId && <p className="text-xs text-ink-3">{p("ytBuiltIn")}</p>}
      <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer" className="text-link text-sm">
        {p("ytConsole")} ↗
      </a>
    </div>
  );
}

function RecentSends({ s, p, locale }: { s: PublishSnapshot; p: Translate; locale: string }) {
  const c = getPublishController();
  const recent = s.stored.recent;
  return (
    <details className="group text-xs" data-publish-recent={recent.length}>
      <summary className={summaryClass}>
        <IconChevronDown size={16} className="mr-2 -rotate-90 text-ink-3 group-open:rotate-0" />
        {p("recent")} <span className="ml-1.5 text-ink-3">({recent.length})</span>
      </summary>
      {recent.length === 0 ? (
        <p className="mt-1 text-xs text-ink-3">{p("recentEmpty")}</p>
      ) : (
        <div className="mt-1.5 space-y-1.5">
          <ul className="max-h-56 divide-y divide-line overflow-y-auto border-y border-line custom-scrollbar">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-2 py-2 text-xs leading-snug" data-publish-recent-item={r.status}>
                <span className="text-ink-3 tabular-nums">{new Date(r.at).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" })}</span>
                <span className="text-ink-2">
                  {r.account || PLATFORM_NAMES[r.platform]}
                </span>
                <span className={r.status === "failed" ? "text-danger" : "text-ink"}>{p(`recentStatus.${r.status}`)}</span>
                <span className="text-ink-3 truncate max-w-[10rem]" title={r.clip}>
                  {r.clip}
                </span>
                {r.link && (
                  <a href={r.link} target="_blank" rel="noopener noreferrer" className="text-link">
                    {p("openPost")} ↗
                  </a>
                )}
                {r.error && (
                  <div className="w-full">
                    <PublishError p={p} code={r.code} raw={r.error} place="send" platform={r.platform} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => c.clearRecent()} className={rowBtn}>
            {p("clearRecent")}
          </button>
        </div>
      )}
    </details>
  );
}

export default function PublishSection({ t, search, matches, bot, loopCaptionOf }: { t: Translate; search: string; matches: Matcher; bot?: BotPanelProps; loopCaptionOf?: LoopCaptionContext /* --- loop-foundation --- */ }) {
  const p = withPageNumbers(useTranslations("Publish"), useLocale());
  const games = useTranslations("Blueprints"); // --- lab-stage-name --- (a Mode Lab game's own name: clipLabel)
  const modes = useTranslations("Modes"); // --- words-from-clip --- (a mode's own one-line description: clipDescription)
  const messages = useMessages() as Record<string, unknown>;
  const c = getPublishController();
  const s = useSyncExternalStore(c.subscribe, c.getSnapshot, c.getServerSnapshot);
  const locale = useLocale();
  const accountT = useTranslations("Account"); // --- user-accounts ---
  const signedInAs = useAccountHint(); // --- user-accounts ---
  const [accountOpen, setAccountOpen] = useState(false); // --- user-accounts --- the account dialog
  const [now, setNow] = useState(() => Date.now());
  // --- desktop-exe --- inside the Windows app (no direct YouTube sign-in there: app:// is no origin Google accepts)
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isDesktopApp()), []);
  useEffect(() => {
    c.start();
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [c]);
  const clip = s.clips.find((x) => x.id === s.clipId) ?? null;
  const botPlan = bot?.plan ?? null;
  // --- words-from-clip --- The plan's words of a clip made with Make me a clip, for the publish clip that is that run (its
  // mode on its seed). Kept per publish clip, so Suggest writes them again after Another clip has made the next one
  // (closing fix: the clip carries them from its offer, so a clip offered before Publish opened, or before a remount, keeps them)
  const madeWords = useRef<Record<string, ClipWords>>({});
  const makeDraft = (x: PublishClip): PublishDraft => {
    const botClip = x.botClipId ? (botPlan?.clips.find((b) => b.id === x.botClipId) ?? null) : null;
    const made = x.words ?? madeWords.current[x.id] ?? madeClipWords(x, bot?.lastMade ?? null);
    if (made) madeWords.current[x.id] = made;
    return defaultDraft({ copy: (messages.ViralBot ?? {}) as BotCopy, strings: { title: String(p.raw("defaultTitle")), caption: String(p.raw("defaultCaption")) }, modeName: clipLabel(t, games, x) /* --- lab-stage-name --- */, mode: x.mode, modeDescription: clipDescription(modes, games, x), site: SITE_NAME, question: x.question /* --- post-kit --- */, botClip: botClip ?? made });
  };
  // --- loop-foundation --- the "Loop style" draft: the page's mode and numbers in the loop clips' words (LoopCaption), shared by every platform
  const loopStyleDraft = (x: PublishClip): PublishDraft => {
    const words = (messages.LoopCaption ?? {}) as Record<string, string>;
    // --- low-findings --- the clip's own run (its mode and numbers when it was made), not the page's settings of the moment
    const ctx = clipLoopCaptionContext(x, loopCaptionOf!);
    const mode = ctx.mode;
    const hook = (words[ctx.hookKey] ?? "{count}").replace("{mode}", clipLabel(t, games, x, mode) /* --- lab-stage-name --- */ ?? "");
    const fields = loopCaption({ mode, hook, count: ctx.count, fact: ctx.factKey ? (words[ctx.factKey] ?? "") : "", locale });
    return { ...emptyDraft(), ...fields };
  };
  useEffect(() => {
    if (clip) c.ensureDraft(clip.id, () => makeDraft(clip));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip?.id]);

  if (search && !PUBLISH_KEYS.some(matches)) return null;

  const plan = sendPlan(s, now);
  const accounts = accountViews(s, now);
  const nothingSetUp = accounts.length === 0 && s.stored.relayProfiles.length === 0 && !s.stored.youtubeClientId && !s.envClientId;
  const canSend = !!clip && plan.targets.length > 0 && plan.blocked.length === 0 && plan.publicOnly.length === 0 && !s.sending;
  const status = s.sending ? "sending" : !clip ? "empty" : "ready";

  return (
    <div className={`space-y-3 border-t border-line pt-3 ${search ? "pb-3" : ""}`} data-publish={status} data-publish-clips={s.clips.length}>
      <span className="flex items-center text-sm font-medium text-ink-3">
        {t("publish")}
        <Tooltip text={t("publishTip")} />
      </span>
      <p className="text-xs text-ink-3 leading-snug">
        {p("intro")}{" "}
        {/* --- sourced-guide --- (in a tab of its own: the block's clips live in this page's memory) */}
        <a href={pageUrl(locale, "/tiktok-ball-videos")} target="_blank" rel="noopener" className="text-link" data-testid="publish-guide">
          {p("guide")}
        </a>
      </p>

      <ClipCard s={s} clip={clip} p={p} t={t} games={games} />

      {clip && <CaptionEditor key={clip.id} s={s} clip={clip} p={p} modeName={clipLabel(t, games, clip)} regenerate={() => c.setDraft(clip.id, makeDraft(clip))} loopStyle={loopCaptionOf ? () => c.setDraft(clip.id, loopStyleDraft(clip)) : undefined /* --- loop-foundation --- */} />}

      {/* Path C: no set-up */}
      <div className="space-y-1.5" data-testid="publish-quick">
        <span className="block text-sm font-medium text-ink-3">{t("publishQuickShare")}</span>
        <div className="grid grid-cols-3 gap-2">
          {PUBLISH_PLATFORMS.map((platform) => (
            <button key={platform} type="button" onClick={() => gate("publish") && void c.quickShare(platform)} /* --- paywall-gate --- */ disabled={!clip} className={`flex flex-col items-center gap-1 px-2 py-2 cursor-pointer rounded-md border border-line-strong text-sm font-medium text-ink hover:border-ink disabled:cursor-not-allowed disabled:border-line disabled:text-ink-3`} data-testid={`publish-share-${platform}`}>
              {/* --- quick-share-pro --- The lock a free visitor's press has always met, shown before the press. It stands under the label, which takes the room over it, so the three locks keep one line when a label wraps. For a Pro licence the lock draws nothing and the label is centred as before. */}
              <span className="my-auto">{p("shareTo", { platform: PLATFORM_NAMES[platform] })}</span>
              <LockBadge />
            </button>
          ))}
        </div>
        {s.share ? (
          <p className="text-xs text-ink-2 leading-snug" data-testid="publish-share-note" data-kind={s.share.kind} data-copied={s.share.copied ? "1" : "0"}>
            {s.share.kind === "desktop"
              ? p(s.share.copied ? "shareDesktop" : "shareDesktopNoCopy", { platform: PLATFORM_NAMES[s.share.platform] })
              : p(`shareOutcome.${s.share.kind}`, { platform: PLATFORM_NAMES[s.share.platform] })}
          </p>
        ) : (
          <p className="text-xs text-ink-3 leading-snug">{p("quickHint")}</p>
        )}
      </div>

      {/* Paths A and B: connected accounts */}
      <div className="space-y-2 border-t border-line pt-3">
        <span className="flex items-center text-sm font-medium text-ink-3">
          {t("publishAccounts")}
        </span>
        {nothingSetUp && (
          <ul className="space-y-1 text-xs text-ink-3 leading-snug list-[square] pl-4 marker:text-ink-3" data-testid="publish-paths">
            {!inApp && <li>{p("pathDirect")}</li>}
            <li>{p("pathRelay")}</li>
            <li>{p("pathShare")}</li>
          </ul>
        )}
        {/* --- user-accounts --- who is signed in, and the account dialog (sign up, sign in, connect channels) without leaving the studio */}
        <p className="text-xs text-ink-3 leading-snug" data-testid="publish-account-line" data-signed-in={signedInAs ? "1" : "0"}>
          {signedInAs ? p("accountSignedIn", { name: signedInAs }) : p("accountSignedOut")}{" "}
          <button type="button" onClick={() => setAccountOpen(true)} className="text-link cursor-pointer" data-testid="publish-account-open">
            {p("accountLink")}
          </button>
        </p>
        {accountOpen && (
          <Dialog title={accountT("eyebrow")} closeLabel={accountT("close")} onClose={() => setAccountOpen(false)} bodyClassName="p-4 sm:p-6">
            <AccountPanel embedded />
          </Dialog>
        )}
        <Accounts s={s} p={p} now={now} inApp={inApp} />
        {inApp && (
          <p className="text-xs text-ink-3 leading-snug" data-testid="publish-app-youtube">
            {p("appYouTube")}
          </p>
        )}
        <label className="flex items-center justify-between gap-2 text-md text-ink-2">
          <span>{p("visibility")}</span>
          <select value={s.stored.visibility} onChange={(e) => c.setVisibility(e.target.value as Visibility)} className={`${selectClass} w-auto`} aria-label={p("visibility")} id="publish-visibility">
            {VISIBILITIES.map((v) => (
              <option key={v} value={v}>
                {p(`visibilities.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => gate("publish") && void c.sendSelected()} /* --- paywall-gate --- */ disabled={!canSend} className={buttonClass({ block: true, wrap: true })} data-testid="publish-send">
          {s.sending ? p("sending") : p("sendSelected", { count: plan.targets.length })}
          <LockBadge /* --- paywall-gate --- */ />
        </button>
        {plan.blocked.length > 0 && <p className="text-xs text-danger leading-snug">{p("overLimit", { platforms: plan.blocked.map((x) => PLATFORM_NAMES[x]).join(", ") })}</p>}
        {plan.publicOnly.includes("instagram") && (
          <p className="text-xs text-danger leading-snug" data-testid="publish-public-only">
            {p("instagramPublicOnly")}
          </p>
        )}
        {plan.tiktokFriends && (
          <p className="text-xs text-warn leading-snug" data-testid="publish-tiktok-friends">
            {p("tiktokUnlisted")}
          </p>
        )}
        {/* --- post-kit --- (TikTok's rules for apps that post: notes.ts) */}
        {tiktokMarkNote(clip, plan.targets) && (
          <p className="text-xs text-warn leading-snug" data-testid="publish-tiktok-mark">
            {p("notes.tiktokMark")}
          </p>
        )}
        {plan.instagramNeedsMp4 && <p className="text-xs text-warn leading-snug">{p("instagramMp4")}</p>}
        {!clip && plan.targets.length > 0 && <p className="text-xs text-ink-3">{p("sendNeedsClip")}</p>}
        {s.sends.length > 0 && (
          <ul className="divide-y divide-line border-y border-line" aria-label={p("progress")} data-publish-sends={s.sends.length}>
            {s.sends.map((item) => (
              <SendRow key={item.key} item={item} p={p} />
            ))}
          </ul>
        )}
      </div>

      <details className="group text-xs border-t border-line pt-3" data-testid="publish-relay-settings">
        <summary className={summaryClass}>
          <IconChevronDown size={16} className="mr-2 -rotate-90 text-ink-3 group-open:rotate-0" />
          {p("relaySettings")}
        </summary>
        <div className="mt-2">
          <RelaySettings s={s} p={p} />
        </div>
      </details>
      {!inApp && (
        <details className="group text-xs" data-testid="publish-yt-settings">
          <summary className={summaryClass}>
          <IconChevronDown size={16} className="mr-2 -rotate-90 text-ink-3 group-open:rotate-0" />
          {p("ytSetup")}
        </summary>
          <div className="mt-2">
            <YouTubeSetup s={s} p={p} />
          </div>
        </details>
      )}
      <RecentSends s={s} p={p} locale={locale} />
    </div>
  );
}
