"use client";

/*
 * --- own-words-first --- An error of a publishing service (the relay, YouTube, Postiz) as the studio shows it: our own plain
 * sentence in the page's language, then the service's own words under "Error details", which a click, a tap or the keyboard
 * opens. Words that say what our sentence says already get no details.
 */

export interface ErrorWordsProps {
  /** Our sentence. */
  own: string;
  /** What the service said, in its own words (usually English, sometimes a code). */
  detail?: string | null;
  /** "Error details" in the page's language. */
  label: string;
  className?: string;
  testId?: string;
  alert?: boolean;
  /** The details stand open: the text may be the app's own advice ("Paste the Postiz API key first"), which Electron hands over in English. */
  open?: boolean;
}

export default function ErrorWords({ own, detail, label, className = "text-xs leading-snug", testId, alert, open }: ErrorWordsProps) {
  const said = detail?.trim();
  return (
    <div className={`${className} text-danger`} role={alert ? "alert" : undefined} data-testid={testId}>
      <p>{own}</p>
      {said && said !== own && (
        <details className="text-ink-2" open={open} data-error-details>
          <summary className="flex min-h-6 cursor-pointer items-center select-none marker:content-none hover:text-ink underline underline-offset-2 [@media(pointer:coarse)]:min-h-11">{label}</summary>
          <p className="break-words">{said}</p>
        </details>
      )}
    </div>
  );
}
