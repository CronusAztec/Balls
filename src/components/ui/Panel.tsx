import type { ReactNode } from "react";
import { cx } from "./cx";

/*
 * --- site-redesign --- A panel: a titled block of a page or of the desk, with optional actions beside its title.
 * --- plate-redesign --- A panel is a column with a hairline above it, not a card: no box, no fill, no radius. Its title
 * is a group label, 13 px in the third ink, in sentence case. Rows inside it are the caller's (label left, control right).
 */
export default function Panel({ title, actions, children, className, bodyClassName, as: Tag = "section", ...rest }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; as?: "section" | "div" | "aside" } & Record<`data-${string}`, string | undefined>) {
  return (
    <Tag className={cx("border-t border-line", className)} {...rest}>
      {(title || actions) && (
        <div className="flex min-h-10 items-center justify-between gap-3 pt-3">
          {title && <h3 className="type-small font-medium text-ink-3">{title}</h3>}
          {actions}
        </div>
      )}
      <div className={cx("py-3", bodyClassName)}>{children}</div>
    </Tag>
  );
}
