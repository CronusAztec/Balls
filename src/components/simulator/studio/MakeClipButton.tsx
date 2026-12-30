"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { useTranslations } from "next-intl";
import Button, { type ButtonSize, type ButtonVariant } from "@/components/ui/Button";
import { IconVideo } from "@/components/ui/icons";
import type { MakeClipKind } from "@/lib/bot/makeClip"; // --- make-clip-start ---
import type { ModeId } from "@/lib/physics/types"; // --- make-clip-status ---

/*
 * --- make-clip --- The "Make me a clip" button of the studio (the Mode block's starter area and the ready screen): one press
 * makes a clip of the mode on the page and opens it (useViralBot.ts makeClip). It says "Making your clip…" while it plans and
 * "Another clip" while the page shows the clip it made (--- make-clip-start --- A-g4 review: but a fixed loop's, which has no other
 * clip), and is off while the page records, renders a batch, races in split screen or plays a daily challenge.
 * --- make-clip-status --- (round two C6, Q7) A screen reader hears the clip a press made: MakeClipStatus, the studio's one polite
 * live region for it, says "Clip ready: Race, 30 seconds" once the clip is on the page, its mode and its length.
 */

/** What the page tells the studio about "Make me a clip". */
export interface MakeClipProps {
  /** Makes one clip of the page's mode and opens it. */
  onMake: () => void;
  /** A clip is being planned. */
  busy: boolean;
  /** The page shows the clip it made (its seed still pinned): the next press is "Another clip". */
  made: boolean;
  /** Recording, a batch, a split-screen race, a daily challenge or the page still loading: no clip can be made now. */
  disabled: boolean;
  /**
   * --- make-clip-start --- (round two A7) What the press makes (lib/bot/makeClip.ts makeClipKind): a template's clip with its
   * hook, or the mode's start look on a run Find found, which ends on the run's own finale.
   */
  kind: MakeClipKind;
  /**
   * --- make-clip-start --- (A-g4 review) The start look is a fixed loop, played as it is (lib/bot/makeClip.ts makeClipAsIs): every
   * press makes the same clip, so a made one keeps the button's own words instead of "Another clip".
   */
  asIs: boolean;
  /** --- plate-redesign --- The daily challenge is on the page: the line under the button says that this is why it is off. */
  daily: boolean;
}

export default function MakeClipButton({ make, variant = "primary", size = "md", block = false, className, testId, title, buttonRef }: { make: MakeClipProps; variant?: ButtonVariant; size?: ButtonSize; block?: boolean; className?: string; testId: string; title?: string /* --- fight-panel --- Fight League's own press says what it does */; buttonRef?: Ref<HTMLButtonElement> /* --- make-clip-start --- (A-g4 review) the page moves a press's focus back to it */ }) {
  const t = useTranslations("SiteRedesign.studio");
  return (
    <Button
      ref={buttonRef}
      variant={make.made && variant === "primary" ? "secondary" : variant}
      size={size}
      block={block}
      className={className}
      // (E1 review) while it plans the button keeps its focus, so a keyboard or a screen reader stays on it: it is marked
      // disabled and ignores a press instead of being disabled outright
      onClick={make.busy ? undefined : make.onMake}
      disabled={make.disabled}
      aria-disabled={make.busy || undefined}
      aria-busy={make.busy || undefined}
      title={title ?? t("makeClipTip")}
      icon={<IconVideo size={16} className={make.busy ? "animate-pulse" : undefined} />}
      data-testid={testId}
      data-make-state={make.busy ? "busy" : make.made ? "made" : "idle"}
    >
      {make.busy ? t("makeClipBusy") : make.made && !make.asIs ? t("makeClipAnother") : t("makeClip")}
    </Button>
  );
}

/**
 * --- make-clip-status --- The polite live region that announces a made clip (useViralBot.ts lastMade): its mode, which a
 * template's clip may change, and the clip length on the page once the press has set it. The page mounts it once, where it
 * always is (Simulator.tsx, beside the stage strip): the buttons come and go with the starter block and the ready screen, and
 * a region added together with its words is not read. Each made clip is announced once, and a second clip with the same words
 * is read again (the words go for a moment first). Nothing is announced on arrival, a mode change or a new clip length.
 * (C-g4 review) The words go, unannounced, once the page moves to another mode: the clip is no longer on the page, and a
 * screen reader that reads the region later would name a clip of another mode.
 * --- lab-stage-name --- (round four M3-R4) The clip is named as the stage strip names the page (`name`, lib/labGame.ts
 * stageWordsKey): a Mode Lab game by its own name, "Clip ready: Last One In, 18 seconds", where it said "Mode Lab" right after
 * the strip had said "Last One In"; a Blueprint of a link and every other mode by the mode's name, as before. The words go,
 * unannounced, once the page plays another game as well.
 */
export function MakeClipStatus({ made, seconds, mode, name }: { made: { mode: ModeId } | null; seconds: number; mode: ModeId; name: string }) {
  const t = useTranslations("SiteRedesign.studio");
  const [words, setWords] = useState("");
  const length = useRef(seconds);
  const shown = useRef(mode); // --- make-clip-status --- (C-g4 review) the page's mode, for the announcement's timer
  const named = useRef(name); // --- lab-stage-name --- (round four M3-R4) the strip's name of the page, for the timer too
  useEffect(() => {
    length.current = seconds;
  }, [seconds]);
  useEffect(() => {
    shown.current = mode;
    if (made && mode !== made.mode) setWords("");
  }, [mode, made]);
  // --- lab-stage-name --- (round four M3-R4) another Mode Lab game on the page (or the game's rules changed): its clip is gone too
  useEffect(() => {
    if (named.current !== name) setWords("");
    named.current = name;
  }, [name]);
  useEffect(() => {
    if (!made) return;
    setWords("");
    const id = window.setTimeout(() => shown.current === made.mode && setWords(t("makeClipReady", { mode: named.current, seconds: length.current })), 150);
    return () => window.clearTimeout(id);
  }, [made, t]);
  return (
    <p role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="make-clip-status">
      {words}
    </p>
  );
}
