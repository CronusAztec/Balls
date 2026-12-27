import type { ReactNode } from "react";
import { cx } from "./cx";

/*
 * --- plate-redesign --- A toast: what just happened, in one sentence, with at most one text action beside it ("Link
 * copied." and Undo). Surface-1 with the control border, radius 4, no shadow. It is a live region (role="status"), so a
 * screen reader hears it without the focus moving; where it stands and how long it stays are the caller's.
 */
export default function Toast({ children, action, className, ...rest }: { children: ReactNode; action?: ReactNode; className?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <div role="status" className={cx("inline-flex min-h-11 max-w-full items-center gap-4 rounded-md border border-line-strong bg-surface-1 px-3.5 py-2 text-md text-ink", className)} {...rest}>
      <span className="min-w-0">{children}</span>
      {action && <span className="shrink-0 font-medium">{action}</span>}
    </div>
  );
}
