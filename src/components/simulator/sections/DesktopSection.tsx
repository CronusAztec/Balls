"use client";

import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { DesktopApi, DesktopInfo, DesktopPrefs, LibraryItem, MediaKind, UpdateStatus } from "@/lib/desktop/contract";
import { getDesktop, pickedToFile } from "@/lib/desktop/bridge";
import { hasSocial } from "@/lib/desktop/capabilities"; // --- old-bridge --- what the app the page runs in can do
import { setHardwarePreferred } from "@/lib/desktop/gpuEncode";
import { mediaKindOfName } from "@/lib/desktop/mediaKinds";
import { aiClipSource, presetForPlatform, rerenderOptions, rerenderSource } from "@/lib/desktop/queueSources";
import { expandBatch } from "@/lib/desktop/renderQueue";
import { linkJobSettings, linkSeed, resolveLinkSettings } from "@/lib/recording/batch";
import type { MakeVideosResult } from "@/lib/desktop/ai/studio";
import type { ClipPlan } from "@/lib/bot/planner";
import type { DesktopPageHooks } from "../desktop/pageHooks";
import { useRenderQueue } from "../desktop/useRenderQueue";
import { useDesktopAi } from "../desktop/useDesktopAi";
import { useCustomContent } from "../desktop/useCustomContent"; // --- custom-content ---
import { useAutopilot } from "../desktop/useAutopilot"; // --- social-autopilot --- the proposal queue, the settings and the 15-minute trigger (it only proposes)
import GpuPanel from "../desktop/GpuPanel";
import QueuePanel from "../desktop/QueuePanel";
import AiPanel from "../desktop/AiPanel";
import LibraryPanel, { type LibrarySuggestCut } from "../desktop/LibraryPanel";
import { suggestCut } from "../desktop/aiCut"; // --- ai-cut --- the local AI proposes a cut for a Library clip
import { beatsOfLibraryItem } from "@/lib/clipEdit/propose"; // --- ai-cut ---
import { loadClipEdit, localClipEdit, parseClipEdit } from "@/lib/clipEdit/spec"; // --- ai-cut --- (--- clip-locale --- localClipEdit)
import AccountsPanel from "../desktop/AccountsPanel"; // --- social-postiz --- the Postiz key and channels
import PostizPostCard, { type CardPrefill } from "../desktop/PostizPostCard"; // --- social-postiz --- phase 2: the approval card and the Posts tab
import PostsPanel from "../desktop/PostsPanel";
import NeedsNewerApp from "../desktop/NeedsNewerApp"; // --- old-bridge --- a tab whose feature this app does not have yet
import WhatsNew from "../desktop/WhatsNew"; // --- changelog ---
import UpdateButton, { useUpdateCheck } from "../desktop/UpdateButton"; // --- manual-update --- the top bar's update control (every tab)
import { pageMakesVideo, queueMakesVideo, updateReadyKey, updateWaitKey } from "@/lib/desktop/updateButton"; // --- manual-update ---
import { clipEditErrorKey } from "@/lib/clipEdit/render"; // --- clip-locale ---
import { errorText, ghostBtn, primaryBtn, rowBtn } from "../desktop/ui"; // --- desktop-autorelease --- (the update banner's buttons)
import { registerDesktopPublishTargets } from "@/lib/publish/desktopTargets"; // --- desktop-exe --- the Library's Publish buttons
import { onLibraryChanged } from "@/lib/desktop/libraryChanged"; // --- cut-reedit ---
import type { PublishPlatform } from "@/lib/publish/platforms";
import { OPEN_SETTING_EVENT } from "@/lib/siteDesign"; // --- review fix (panel-basics) --- (the Library's "show the Publish block")

import { IconClose } from "@/components/ui/icons"; // --- site-redesign ---
/*
 * --- desktop-exe --- The Desktop group of the simulator: shown only inside the Windows app (where the preload script put
 * `window.desktop`), under the simulator – GPU, Render queue, AI studio and Library. It also answers the app's menu, tray and
 * shortcuts, and opens media dropped on the window, picked in the native dialogs or passed to the app with the page's own
 * upload handlers. On the website it renders nothing and changes nothing.
 *
 * --- old-bridge --- The app may be older than the page (its bridge keeps apiVersion 1 while channels are added): what came
 * later is asked of lib/desktop/capabilities.ts first, a tab whose feature the app lacks says which version brings it, and an
 * error in the group stops the group only (without a boundary React unmounts the whole page, the simulator with it).
 */

export const DESKTOP_TABS = ["gpu", "queue", "ai", "library", "accounts" /* --- social-postiz --- */, "posts" /* --- social-postiz --- phase 2: what became of the posts ("queue" is the render queue) */] as const;
export type DesktopTab = (typeof DESKTOP_TABS)[number];
/** --- desktop-exe --- The Publish platforms by their own names (the same in every language). */
const PLATFORM_NAMES: Record<PublishPlatform, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };

export default function DesktopSection({ page }: { page: DesktopPageHooks }) {
  const [bridge, setBridge] = useState<DesktopApi | null>(null);
  useEffect(() => setBridge(getDesktop()), []);
  if (!bridge) return null;
  return (
    <>
      <DesktopBoundary bridge={bridge}>
        <DesktopStudio bridge={bridge} page={page} />
      </DesktopBoundary>
      <WhatsNew /* --- changelog --- the notice after an update (fixed on the screen, so it takes no place in the grid) */ />
    </>
  );
}

/** --- old-bridge --- An error in the Desktop group stops the group, not the page: it says so, and the app's log gets it. */
class DesktopBoundary extends Component<{ bridge: DesktopApi; children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };
  static getDerivedStateFromError(err: unknown) {
    return { error: errorText(err) };
  }
  componentDidCatch(err: unknown) {
    try {
      this.props.bridge.log("error", `Desktop group stopped: ${errorText(err)}`);
    } catch {
      // the log is a courtesy: the group's note says it already
    }
  }
  render() {
    return this.state.error === null ? this.props.children : <DesktopFailed error={this.state.error} />;
  }
}

function DesktopFailed({ error }: { error: string }) {
  const t = useTranslations("Desktop");
  return (
    <section className="lg:col-span-3 border-t border-line px-4 py-4 text-sm text-danger sm:px-6" data-desktop-failed="" role="alert" aria-label={t("groupTitle")}>
      {t("groupFailed", { error })}
    </section>
  );
}

function DesktopStudio({ bridge, page }: { bridge: DesktopApi; page: DesktopPageHooks }) {
  const t = useTranslations("Desktop");
  // --- ai-cut --- the Clip editor's words the queue's cut step and the AI's hook examples use (its own namespace, not Desktop's)
  const editor = useTranslations("ClipEditor");
  const cutCard = useMemo(() => ({ title: editor("cardTitle"), note: editor("cardNote") }), [editor]);
  const hookIdeas = useMemo(() => (["escape", "winner", "wait", "count"] as const).map((k) => editor(`ideas.${k}`)), [editor]);
  const fl = useTranslations("FightLeague"); // --- legal-audit --- the fan-made badge a Fight League job's cut carries again
  const pageRef = useRef(page);
  pageRef.current = page;
  const rootRef = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<DesktopTab>("queue");
  const [prefs, setPrefs] = useState<DesktopPrefs | null>(null);
  const [info, setInfo] = useState<DesktopInfo | null>(null);
  const [update, setUpdate] = useState<UpdateStatus | null>(null);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [updateLater, setUpdateLater] = useState<string | null>(null); // --- desktop-autorelease --- the version "Later" hid
  // --- social-postiz --- phase 2: whether a Postiz key is stored (the Library's "Post with Postiz" needs one) and the open card
  const [postizConfigured, setPostizConfigured] = useState(false);
  const [postizCard, setPostizCard] = useState<{ item: LibraryItem; prefill?: CardPrefill } | null>(null);
  // --- old-bridge --- the bridge with Postiz, the queue and the autopilot (app 1.4.0), or null in an older app
  const socialBridge = useMemo(() => (hasSocial(bridge) ? bridge : null), [bridge]);

  useEffect(() => {
    bridge.prefs
      .get()
      .then((p) => {
        setPrefs(p);
        setHardwarePreferred(p.preferHardware);
      })
      .catch((err: unknown) => setNotice(errorText(err)));
    bridge.info().then(setInfo).catch(() => {});
    // --- low-findings-2 --- the updater's status as it is, never a check: the app's own quiet schedule checks 8 s after launch
    // (a manual check at every start made an offline start show "error" and doubled the quiet one); the events keep it fresh
    bridge.update.status?.().then(setUpdate).catch(() => {});
    return bridge.on("update", setUpdate);
  }, [bridge]);
  const changePrefs = useCallback(
    (patch: Partial<DesktopPrefs>) => {
      bridge.prefs
        .set(patch)
        .then((p) => {
          setPrefs(p);
          setHardwarePreferred(p.preferHardware);
        })
        .catch((err: unknown) => setNotice(errorText(err)));
    },
    [bridge],
  );
  const refreshLibrary = useCallback(() => {
    bridge.library.list().then(setLibrary).catch(() => {});
  }, [bridge]);
  // --- cut-reedit --- a clip saved outside the group (the Publish block's Clip editor) is read too
  useEffect(() => onLibraryChanged(refreshLibrary), [refreshLibrary]);
  // --- social-postiz --- the key's status, read again whenever the tab changes (a key saved or forgotten in Accounts)
  useEffect(() => {
    if (!socialBridge) return; // --- old-bridge --- an app without Postiz: no key, no "Post with Postiz"
    let gone = false;
    socialBridge.social.key
      .status()
      .then((s) => !gone && setPostizConfigured(s.configured))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [socialBridge, tab]);

  // --- ai-cut --- a job that carries a cut is cut after it is saved; a cut that fails is said here, the clip itself is in the Library
  const queue = useRenderQueue(bridge, pageRef, prefs?.outputFolder ?? "", refreshLibrary, {
    card: cutCard,
    fanMade: fl("canvasFanMade"),
    // --- clip-locale --- a file the editor cannot open or step through is said in the page's language, any other failure as it came
    onFailed: (job, error, thrown) => {
      const key = clipEditErrorKey(thrown);
      setNotice(key ? t("jobCutFailedWhy", { name: job.name, reason: editor(key) }) : t("jobCutFailed", { name: job.name, error }));
    },
    // a saved cut is said too, with the free run's mark named as the editor names it (a cut stamps the frames again)
    onCut: (job, result) => setNotice(result.watermarked ? `${t("jobCutSaved", { name: job.name })} ${editor("watermarked")}` : t("jobCutSaved", { name: job.name })),
  });
  const addAiClips = useCallback(
    (result: MakeVideosResult, plans: ClipPlan[], options: { start: boolean }): boolean => {
      // --- ai-cut --- the user's remembered spec: its address goes on every cut of this run (--- clip-locale --- none yet: the
      // default with the hook in the page's language)
      const base = loadClipEdit(undefined, localClipEdit(editor("ideas.escape")));
      const specs = result.clips.flatMap((clip) => {
        const plan = plans.find((p) => p.id === clip.planId);
        if (!plan) return [];
        return expandBatch([aiClipSource(clip, plan, base)], { resolutions: ["1080x1920"], fps: [60], codecs: ["h264"], presets: [presetForPlatform(clip.platform)] });
      });
      const added = queue.add(specs);
      // --- ai-cut --- one click from the prompt to the files: the queue starts when the panel asked for it (and the panel's
      // card says what this run did, not what its checkbox says now)
      if (options.start && added > 0) {
        queue.start();
        setNotice(t("aiStartedNotice", { count: added }));
        return true;
      }
      setNotice(t("aiQueuedNotice", { count: added }));
      return false;
    },
    [queue, t, editor],
  );
  const reloadPrefs = useCallback(() => {
    bridge.prefs.get().then(setPrefs).catch(() => {});
  }, [bridge]);
  const custom = useCustomContent(bridge); // --- custom-content --- the player's own fighters (they join the roster here) and modes
  const ai = useDesktopAi(bridge, pageRef, addAiClips, reloadPrefs, custom, queue.pendingCuts);
  // --- social-autopilot --- the trigger runs while the Desktop group is shown (whichever tab), only when the AI can answer and
  // no studio job is on; its proposals go to the queue, where the Posts tab's "Review and approve" opens the card
  const aiRef = useRef(ai);
  aiRef.current = ai;
  // --- ai-cut --- a master whose TikTok cut is still being made waits for a later run (its cut is then offered with it)
  const autopilot = useAutopilot(bridge, page.locale, useCallback(() => !!aiRef.current.status?.ready && !aiRef.current.running, []), queue.pendingCuts);
  // --- ai-cut --- "Suggest with AI" in the Library's Clip editor: the clip's beats as far as a Library item knows them, the
  // user's current spec as the base, the editor's hook ideas as examples (offered only while the app's AI is ready)
  const suggestLibraryCut = useCallback<LibrarySuggestCut>((item, input) => suggestCut(bridge, pageRef.current.locale, beatsOfLibraryItem(item, input.durationSec), parseClipEdit(input.current), hookIdeas, input.request ?? "", input.signal), [bridge, hookIdeas]);

  // --- desktop-exe --- the Publish feature's paths as the Library's one-click targets (lib/publish/desktopTargets.ts):
  // the accounts ticked in the Publish block, and the quick share of the clip's platform
  useEffect(
    () =>
      registerDesktopPublishTargets(
        {
          accounts: t("libTargetAccounts"),
          share: (platform) => t("libTargetShare", { platform: PLATFORM_NAMES[platform] }),
          noAccounts: t("libPublishNoAccounts"),
          someFailed: (failed, total) => t("libPublishSomeFailed", { failed, total }),
          busy: t("libPublishBusy"),
          shared: (platform, copied) => t(copied ? "libShared" : "libSharedNoCopy", { platform: PLATFORM_NAMES[platform] }),
        },
        {
          // --- review fix (panel-basics) --- the Publish block mounts once its Recording row opens: the panel opens the group
          // and the row and brings it into view (the fast export card's Publish button does the same)
          showPublish: () => window.dispatchEvent(new CustomEvent(OPEN_SETTING_EVENT, { detail: "publish" })),
          reveal: (item) => void bridge.library.reveal(item.id).catch(() => {}),
          navigator: typeof navigator !== "undefined" ? navigator : null,
          openUrl: (url) => void window.open(url, "_blank"),
          // --- social-postiz --- phase 2: "Post with Postiz" opens the approval card (only while a key is stored)
          postiz: {
            configured: postizConfigured,
            label: t("postizTargetLabel"),
            button: t("postizPostButton"),
            opened: t("postizCardOpened"),
            onOpenPostizCard: (item) => {
              setPostizCard({ item });
              setTimeout(() => document.querySelector("[data-testid=postiz-post-card]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
            },
          },
        },
      ),
    [bridge, t, postizConfigured],
  );

  const show = useCallback((next: DesktopTab) => {
    setTab(next);
    setTimeout(() => rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }, []);

  /** A file from a dialog, a drop or the command line goes where the page's own upload of that kind goes. */
  const openFile = useCallback(
    (file: File, kind: MediaKind | "model" | "unknown") => {
      const media = pageRef.current.media;
      if (kind === "song") media.song(file);
      else if (kind === "video") media.video(file);
      else if (kind === "midi") media.midi(file);
      else if (kind === "image") media.image(file);
      else if (kind === "project") media.project(file);
      else if (kind === "model") {
        show("ai");
        setNotice(t("dropModelHint"));
        return;
      } else {
        setNotice(t("dropUnknown", { name: file.name }));
        return;
      }
      setNotice(t("opened", { name: file.name }));
    },
    [show, t],
  );
  const pick = useCallback(
    (kind: MediaKind) => {
      bridge.dialogs
        .pickMedia(kind)
        .then((picked) => picked && openFile(pickedToFile(picked), picked.kind))
        .catch((err: unknown) => setNotice(errorText(err)));
    },
    [bridge, openFile],
  );

  // The app's menu, tray and shortcuts.
  useEffect(
    () =>
      bridge.on("menu", (action) => {
        const actions = pageRef.current.actions;
        if (action === "gpu" || action === "queue" || action === "ai" || action === "library") show(action);
        else if (action === "open-song") pick("song");
        else if (action === "open-video") pick("video");
        else if (action === "open-project") pick("project");
        else if (action === "start") actions.startPause();
        else if (action === "restart") actions.restart();
        else if (action === "fast-export") actions.fastExport();
        else if (action === "record") actions.record();
        else if (action === "find") actions.find();
      }),
    [bridge, show, pick],
  );
  // Files passed to the app (a second start, "Open with").
  useEffect(() => bridge.on("openFile", (picked) => openFile(pickedToFile(picked), picked.kind)), [bridge, openFile]);
  // Media dropped anywhere on the window that no drop zone of the panel took.
  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (e.defaultPrevented) return;
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      e.preventDefault();
      for (const file of files.slice(0, 4)) openFile(file, mediaKindOfName(file.name));
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [openFile]);

  const rerender = useCallback(
    async (item: LibraryItem) => {
      try {
        const r = await resolveLinkSettings(item.meta.link);
        if (!r.ok) throw new Error(t("libRerenderFailed"));
        const settings = linkJobSettings(r.settings, pageRef.current.settings);
        // --- ai-cut --- a master's re-render makes its cut again; a cut file's re-render is the master alone
        // --- insights --- a re-render is the same clip: it keeps the genes it was made with (the Clip editor's genes of a cut and a
        // clip saved before 1.6.0 get the link's, with the item's copy, so the master is scored from its run)
        const clip = rerenderSource(item, settings, linkSeed(item.meta.link) ?? item.meta.seed, pageRef.current.modeQuestion(settings) /* --- question-gene --- */);
        const codec = item.encoder?.startsWith("hevc") || item.encoder === "libx265" ? "hevc" : item.encoder?.startsWith("av1") || item.encoder?.includes("av1") ? "av1" : "h264";
        queue.add(expandBatch([clip], rerenderOptions(settings, codec, presetForPlatform(item.meta.platform)))); // --- uncap-all --- (review fix) (the page's frame rate as typed, not 30 or 60)
        show("queue");
      } catch (err) {
        setNotice(errorText(err));
      }
    },
    [queue, show, t],
  );

  // --- desktop-autorelease --- no restart while a clip renders or encodes (the update then installs when the app quits)
  // --- ai-cut --- a cut in progress counts: its job is done already, but a restart now would lose the cut
  // --- manual-update --- and a running queue with jobs left: the moment between two jobs is no end (queueMakesVideo)
  const queueRendering = queueMakesVideo(queue.state, queue.cutting);
  // --- manual-update --- and the page's own fast export, Record video or batch: no queue job, but a restart would lose it too
  const rendering = queueRendering || pageMakesVideo(page);
  const updateBanner = update?.state === "ready" && !!update.version && updateLater !== update.version;
  // --- manual-update --- one manual check for the top bar and the GPU tab: either click empties the note until it is answered
  const updateCheck = useUpdateCheck(bridge);

  // --- plate-redesign --- the clips the queue still has to make (a cut in progress is one: its job is done already)
  const clipsLeft = Math.max(1, queue.state.jobs.filter((j) => j.status === "queued" || j.status === "rendering" || j.status === "encoding").length + (queue.cutting ? 1 : 0));

  if (!prefs) return null;
  return (
    <section ref={rootRef} className="lg:col-span-3 border-t border-line-strong px-4 pt-5 pb-8 scroll-mt-14 sm:px-6" data-desktop-group="" data-desktop-tab={tab} aria-label={t("groupTitle")}>
      {/* --- plate-redesign --- the title, then one line: the tabs as words on a hairline, the open one over a 2 px ink line
          (a queue with work left says how many clips), and what the app itself offers at its right */}
      <h2 className="type-h3 text-ink">{t("groupTitle")}</h2>
      <div className="mt-2 -mb-px flex flex-wrap items-end gap-x-6 gap-y-2 border-b border-line">
        <nav className="flex min-w-0 gap-6 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label={t("groupTitle")}>
          {DESKTOP_TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              data-testid={`desktop-tab-${id}`}
              className={`-mb-px min-h-10 shrink-0 cursor-pointer border-b-2 text-md whitespace-nowrap [@media(pointer:coarse)]:min-h-11 ${tab === id ? "border-ink font-semibold text-ink" : "border-transparent text-ink-2 hover:text-ink"}`}
            >
              {t(`tab.${id}`)}
              {id === "queue" && (queueRendering || queue.state.jobs.some((j) => j.status === "queued")) && <span className="num ml-1.5 text-sm font-normal text-ink-3">{clipsLeft}</span>}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-2 pb-2">
          {/* --- manual-update --- always in sight: check, the download's percent, Restart and update, or the Download page */}
          <UpdateButton bridge={bridge} update={update} rendering={rendering} waitHint={!updateBanner} autoUpdate={prefs.autoUpdate} asking={updateCheck.asking} onCheck={updateCheck.check} />
          {(["song", "video", "project"] as const).map((kind) => (
            <button key={kind} type="button" onClick={() => pick(kind)} className={ghostBtn}>
              {t(`open.${kind}`)}
            </button>
          ))}
        </div>
      </div>
      {/* --- desktop-autorelease --- an update is downloaded: Restart and update / Later (hidden for this version until the next launch) */}
      {updateBanner && update?.version && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 -mb-px border-b border-line py-3 text-sm text-ink" data-testid="desktop-update-banner" role="status">
          <span className="flex-1">{t(updateReadyKey(prefs.autoUpdate), { version: update.version, progress: 100 })}</span>
          {/* --- manual-update --- waiting for a render, the button keeps a keyboard user's focus: aria-disabled with no click, as the top bar's */}
          <button type="button" className={primaryBtn} aria-disabled={rendering || undefined} aria-describedby={rendering ? "desktop-update-wait-banner" : undefined} onClick={rendering ? undefined : () => void bridge.update.install()} data-testid="desktop-update-restart">
            {t("appRestartUpdate")}
          </button>
          <button type="button" className={rowBtn} onClick={() => setUpdateLater(update.version)} data-testid="desktop-update-later">
            {t("updateLater")}
          </button>
          {rendering && <span id="desktop-update-wait-banner" className="basis-full text-ink-3">{t(updateWaitKey(prefs.autoUpdate))}</span>}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 -mb-px border-b border-line py-2 text-sm text-ink-2" data-testid="desktop-notice">
          <span className="flex-1">{notice}</span>
          <button type="button" className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center text-ink-3 hover:text-ink [@media(pointer:coarse)]:size-11" onClick={() => setNotice(null)} aria-label={t("dismiss")}>
            <IconClose size={14} />
          </button>
        </div>
      )}
      {/* --- social-postiz --- the approval card, above whatever tab is open (it stays while the user looks at the Library or the Posts tab) */}
      {postizCard && socialBridge && <PostizPostCard key={`${postizCard.item.id}:${postizCard.prefill?.queueItemId ?? (postizCard.prefill ? "retry" : "new")}`} bridge={socialBridge} item={postizCard.item} prefill={postizCard.prefill} onClose={() => setPostizCard(null)} />}
      {tab === "gpu" && <GpuPanel bridge={bridge} prefs={prefs} info={info} update={update} rendering={rendering} updateAsking={updateCheck.asking} onCheckUpdates={updateCheck.check} onPrefs={changePrefs} />}
      {tab === "queue" && <QueuePanel bridge={bridge} queue={queue} page={page} folder={prefs.outputFolder} onFolder={(outputFolder) => changePrefs({ outputFolder })} />}
      {tab === "ai" && <AiPanel ai={ai} custom={custom} prefs={prefs} page={page} onQueueTab={() => show("queue")} bridge={bridge} /* --- desktop-ai-fix --- (the AI status panel) */ />}
      {tab === "library" && <LibraryPanel bridge={bridge} items={library} onRefresh={refreshLibrary} onRerender={(item) => void rerender(item)} onSuggestCut={ai.status?.ready ? suggestLibraryCut : undefined /* --- ai-cut --- */} />}
      {/* --- old-bridge --- Accounts and Posts in an app older than Postiz: the version that brings them */}
      {tab === "accounts" && (socialBridge ? <AccountsPanel bridge={socialBridge} /* --- social-postiz --- */ /> : <NeedsNewerApp capability="social" />)}
      {tab === "posts" && !socialBridge && <NeedsNewerApp capability="social" />}
      {tab === "posts" && socialBridge && (
        <PostsPanel
          bridge={socialBridge}
          onRetry={(item, prefill) => setPostizCard({ item, prefill })}
          onAccounts={() => show("accounts")}
          /* --- social-postiz --- phase 2 */
          autopilot={autopilot}
          onReview={(item, prefill) => {
            setPostizCard({ item, prefill });
            setTimeout(() => document.querySelector("[data-testid=postiz-post-card]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
          }}
          /* --- social-autopilot --- phases 3–4: the Proposed group and the Autopilot card */
        />
      )}
    </section>
  );
}
