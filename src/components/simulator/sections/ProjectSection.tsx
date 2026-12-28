"use client";

import { buttonClass } from "@/components/ui/Button"; // --- plate-redesign ---
import { useEffect, useRef, useState } from "react";
import type { Matcher, Translate } from "../ControlPrimitives";
import type { ProjectPanelProps } from "../useProjectFiles";
import { PROJECT_EXTENSION, formatBytes, type ProjectAssetKind } from "@/lib/project";

import { IconChevronDown } from "@/components/ui/icons"; // --- site-redesign ---
/**
 * --- project-files --- "Project file" block of the panel, under Saved Presets: a name, the media that would go into
 * the file (with their sizes and a warning above 25 MB), Export project and Import project. Dropping a project file
 * anywhere on the panel imports it too (ProjectDropZone.tsx); the work is done in useProjectFiles.ts.
 */

/** Search keys (Controls namespace): the search box shows this block for "project", "export", "import"… */
export const PROJECT_KEYS = ["projectFiles", "exportProject", "importProject"];

const MEDIUM_LABELS: Record<ProjectAssetKind, string> = {
  ballImage: "projectMediumBallImage",
  hitSample: "projectMediumHitSample",
  wallBreakSound: "projectMediumWallBreakSound",
  sliceSong: "projectMediumSliceSong",
  musicBed: "projectMediumMusicBed",
  midi: "projectMediumMidi",
  paintPicture: "projectMediumPaintPicture",
  backgroundImage: "projectMediumBackgroundImage",
  beatMedia: "projectMediumBeatMedia", // --- video-beats ---
};

const TONES = { ok: "text-ok", warn: "text-warn", error: "text-danger" } as const;

export default function ProjectSection({ t, search, matches, project }: { t: Translate; search: string; matches: Matcher; project: ProjectPanelProps }) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  // A drop on the panel reports here: open the block so its result is seen.
  useEffect(() => {
    if (project.status || project.busy) setOpen(true);
  }, [project.status, project.busy]);
  if (search && !PROJECT_KEYS.some(matches)) return null;

  const busy = project.busy !== null;
  const body = (
    <div className="space-y-3" data-testid="project-section">
      <p className="text-xs text-ink-3 leading-relaxed">{t("projectFilesDesc")}</p>
      <div className="space-y-1.5">
        <label className="flex items-center text-md text-ink-2" htmlFor="project-name">
          {t("projectName")}
        </label>
        <input
          id="project-name"
          type="text"
          value={project.name}
          onChange={(e) => project.onNameChange(e.target.value)}
          placeholder={t("projectNamePlaceholder")}
          maxLength={80}
          className="w-full px-3 py-2 bg-transparent text-ink rounded border border-line-strong hover:border-ink focus:border-ink placeholder:text-ink-3 text-sm"
        />
        <p className="text-xs text-ink-3 num truncate" title={project.fileName}>
          {project.fileName}
        </p>
      </div>
      <div className="divide-y divide-line border-y border-line" data-testid="project-media">
        {project.media.length === 0 ? (
          <p className="py-2 text-xs text-ink-3">{t("projectMediaNone")}</p>
        ) : (
          <>
            {project.media.map((m) => (
              <div key={m.kind} className="flex items-center gap-2 py-2 text-xs" data-kind={m.kind}>
                <span className="text-ink-2 shrink-0">{t(MEDIUM_LABELS[m.kind])}</span>
                <span className="flex-1 min-w-0 truncate text-ink-2" title={m.name}>
                  {m.name}
                </span>
                <span className="text-ink-3 num shrink-0">{formatBytes(m.bytes)}</span>
              </div>
            ))}
            <div className="flex justify-between py-2 text-xs">
              <span className="text-ink-2">{t("projectMediaTotal")}</span>
              <span className={`num ${project.totalBytes > project.warnBytes ? "text-warn" : "text-ink-2"}`}>{formatBytes(project.totalBytes)}</span>
            </div>
          </>
        )}
      </div>
      {project.totalBytes > project.warnBytes && (
        <p className="text-xs text-warn leading-relaxed" data-testid="project-size-warning">
          {t("projectLargeWarning", { size: formatBytes(project.totalBytes), limit: formatBytes(project.warnBytes) })}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={project.onExport}
          disabled={busy}
          className={buttonClass({ wrap: true })}
        >
          {t("exportProject")}
        </button>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy || project.importLocked} // --- review fix (recording-export) --- (not while a batch or a fast export renders)
          title={project.importLocked ? t("projectImportLocked") : undefined}
          className={buttonClass({ wrap: true })}
        >
          {t("importProject")}
        </button>
        <input
          ref={inputRef}
          id="project-file-input"
          type="file"
          accept={`${PROJECT_EXTENSION},.json,application/json`}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              project.onImport(file);
              e.target.value = "";
            }
          }}
        />
      </div>
      <p className="text-xs text-ink-3 leading-relaxed">{t("projectDropHint")}</p>
      {project.importLocked && !busy && project.status?.key !== "projectImportLocked" && (
        <p className="text-xs text-warn leading-relaxed" data-testid="project-import-locked">
          {t("projectImportLocked")}
        </p>
      ) /* --- review fix (recording-export) --- */}
      {busy && (
        <div className="flex items-center gap-2 text-sm text-ink-2" role="status">
          {t(project.busy === "export" ? "projectExporting" : "projectImporting")}
        </div>
      )}
      {!busy && project.status && (
        <p className={`text-xs leading-relaxed ${TONES[project.status.tone]}`} role="status" data-testid="project-status" data-tone={project.status.tone}>
          {t(project.status.key, project.status.values)}
        </p>
      )}
    </div>
  );

  if (search) return <div className="border-b border-line pb-3">{body}</div>;
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-10 w-full cursor-pointer items-center text-left text-md text-ink-2 hover:text-ink [@media(pointer:coarse)]:min-h-11" // --- plate-redesign --- (a row that folds, as FoldRow.tsx)
      >
        <span>{t("projectFiles")}</span>
        <IconChevronDown size={16} aria-hidden="true" className={`ml-auto text-ink-3 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="pt-1 pb-3">{body}</div>}
    </div>
  );
}
