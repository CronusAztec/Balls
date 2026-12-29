"use client";

import { Component, useLayoutEffect, useRef, type ReactNode } from "react";
import { isChunkLoadFailure } from "@/lib/chunkLoad";

/*
 * --- plate-redesign --- The studio's layout keeps the studio's own card. When a script of the studio does not arrive, the
 * skeleton's watcher (StudioSkeleton.tsx) reloads once and then says "The studio did not load" with Reload. The page's loader
 * gives up on that same script by itself after 120 s, and the error it hands React made the locale's error page take the
 * card's place while the visitor read it. This boundary takes that one error, only while the studio's card stands, and draws
 * the same card again. Every other error goes on to the locale's error page (app/[locale]/error.tsx) as before: a script that
 * fails on the way into the studio, before any card, and a studio that stops working.
 * Only the simulator's layout imports this module, as StudioLoading.tsx: it must be there before the page's own scripts.
 */

export default class StudioLoadGuard extends Component<{ card: ReactNode; children: ReactNode }, { error: unknown; kept: boolean }> {
  state = { error: null as unknown, kept: false };

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error("The studio failed"), kept: isChunkLoadFailure(error) && !!document.querySelector("[data-studio-skeleton][data-failed]") };
  }

  render() {
    if (this.state.error === null) return this.props.children;
    if (!this.state.kept) throw this.state.error;
    return <FailedCard>{this.props.card}</FailedCard>;
  }
}

/** The skeleton in its failed state, drawn by React: its inline script does not run here, so the mark and the click are ours. */
function FailedCard({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current?.querySelector("[data-studio-skeleton]");
    root?.setAttribute("data-failed", "");
    root?.setAttribute("aria-busy", "false");
  }, []);
  return (
    <div ref={ref} onClick={(e) => e.target instanceof Element && e.target.closest("[data-skeleton-reload]") && window.location.reload()}>
      {children}
    </div>
  );
}
