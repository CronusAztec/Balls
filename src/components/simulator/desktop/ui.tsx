"use client";

import type { ReactNode } from "react";
import { stripIpcPrefix } from "@/lib/desktop/errors"; // --- desktop-ai-fix ---
import { buttonClass } from "@/components/ui/Button";
import UiChip from "@/components/ui/Chip";
import { segBox, segCell } from "../ControlPrimitives";

/* --- desktop-exe --- Small building blocks of the Desktop group.
   --- plate-redesign --- The kit's own (components/ui): the solid button for a tab's one main action, outlined buttons beside
   it, `rowBtn` (a text link) for what a row of a list can do, a part of a tab under a hairline instead of a card. */

export const primaryBtn = buttonClass({ variant: "primary", size: "sm", wrap: true });
export const ghostBtn = buttonClass({ variant: "secondary", size: "sm", wrap: true });
export const dangerBtn = buttonClass({ variant: "danger", size: "sm", wrap: true });
export { rowBtn, rowDangerBtn } from "../ControlPrimitives";
export const inputClass = "rounded-md border border-line-strong bg-transparent px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-3 hover:border-ink focus:border-ink [@media(pointer:coarse)]:min-h-11";

export function Card({ title, children, actions, testId }: { title: string; children: ReactNode; actions?: ReactNode; testId?: string }) {
  return (
    <div className="space-y-3 border-t border-line pt-3 pb-4" data-testid={testId}>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 className="text-md font-semibold text-ink">{title}</h3>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

/** --- plate-redesign --- The name of a group of controls inside a part: small, in sentence case. */
export function GroupLabel({ children }: { children: ReactNode }) {
  return <p className="text-sm font-medium text-ink-3">{children}</p>;
}

/** Progress: a 2 px line in the ink, the danger colour when it is an alarm. */
export function Bar({ value, tone = "ink" }: { value: number; tone?: "ink" | "danger" }) {
  return (
    <div className="h-0.5 w-full overflow-hidden bg-surface-3">
      <div className={`h-full ${tone === "danger" ? "bg-danger" : "bg-ink"} transition-[width] duration-200`} style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
    </div>
  );
}

export function Chip({ on, onClick, children, testId }: { on: boolean; onClick: () => void; children: ReactNode; testId?: string }) {
  return (
    <UiChip pressed={on} onClick={onClick} data-testid={testId}>
      {children}
    </UiChip>
  );
}

/** --- plate-redesign --- One of a few: the settings panel's joined box, its chosen cell filled. (A Chip is one of several that may be on together.) */
export function Segments({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={`${segBox} inline-flex max-w-full flex-wrap`}>
      {children}
    </div>
  );
}

export function Segment({ on, onClick, children, testId }: { on: boolean; onClick: () => void; children: ReactNode; testId?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-8 px-2.5! whitespace-nowrap [@media(pointer:coarse)]:min-h-11 ${segCell(on)}`} data-testid={testId}>
      {children}
    </button>
  );
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${bytes} B`;
}

export function formatSeconds(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "–";
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m > 0 ? `${m}:${s.toFixed(0).padStart(2, "0")}` : `${s.toFixed(1)} s`;
}

/** An IPC error without Electron's "Error invoking remote method" prefix (--- desktop-ai-fix --- wherever it sits in the message). */
export function errorText(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return stripIpcPrefix(text);
}
