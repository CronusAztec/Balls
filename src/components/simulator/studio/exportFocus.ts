/*
 * --- run-end-focus --- Where the focus goes after a press that starts a fast export and whose button then goes or is off: Export this
 * run (RunEndCard.tsx) and, --- second-opening ---, Same run, other opening (ExportResult.tsx).
 */

/** Hands the focus `button` held on to the running export's Cancel in the transport bar, unless the visitor has moved it since. */
export function focusExportCancel(button: Element): void {
  // (the export may first set its run up again: its Cancel is looked for over 4 s, then given up)
  const until = performance.now() + 4000;
  const pass = () => {
    const cancel = document.querySelector<HTMLButtonElement>('.studio-transport [data-fast-export="running"] button');
    if (cancel) {
      if (!document.activeElement || document.activeElement === document.body || document.activeElement === button) cancel.focus({ preventScroll: true });
      return;
    }
    if (performance.now() < until) window.setTimeout(pass, 50);
  };
  window.setTimeout(pass, 0);
}
