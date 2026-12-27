import { useTranslations } from "next-intl";
import { modesForFilter } from "@/lib/siteDesign";
import { assetPath } from "@/lib/site";

/*
 * --- site-redesign --- How it works: three steps in one row.
 * --- plate-redesign --- "How a clip is made": one run of Classic in three frames (its start, the middle of the run, the
 * verdict), each a 9:16 plate with one step as its caption: the frame's time in tabular figures, the step's name in 600 and
 * its sentence. Three across from 640 px; on a phone a list, each frame at 128 px beside its caption. The frames are stills
 * of a free export of that run, watermark and all (public/home/, see HOW_FRAMES).
 */

/**
 * The three frames: public/home/classic-<file>.webp, 540 × 960, frames of one watermarked export of Classic's card look
 * (lib/thumbnails/heroMoments.ts, seed 1) made with the agent toolbox's `render`, at these seconds of the clip.
 * They are pictures of a look, like the mode cards: when the look a card opens changes, render them again with the cards
 * (the words a frame carries are the canvas's, in the language it was rendered in).
 */
const HOW_FRAMES = [
  { step: "step1", file: "start", at: "0:00" },
  { step: "step2", file: "middle", at: "0:05" },
  { step: "step3", file: "verdict", at: "0:17" },
] as const;

export default function HowItWorks() {
  const t = useTranslations("HowItWorks");
  const headings = useTranslations("Headings");
  const modes = useTranslations("Modes");
  const count = modesForFilter("all").length;
  const mode = modes("classic.name");
  return (
    <section className="border-b border-line" aria-labelledby="how-title">
      <div className="site-container home-section">
        <div className="home-side">
          <h2 id="how-title" className="type-h2 text-ink">
            {headings("howItWorks")}
          </h2>
          <p className="home-side-text">{t("intro", { mode })}</p>
        </div>
        <ol className="home-main grid gap-y-5 sm:grid-cols-3 sm:gap-x-6">
          {HOW_FRAMES.map(({ step, file, at }) => (
            <li key={step} className="grid grid-cols-[128px_minmax(0,1fr)] items-start gap-x-4 sm:block">
              <div className="aspect-[9/16] bg-plate">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={assetPath(`/home/classic-${file}.webp`)} alt={t("frameAlt", { mode, time: at })} loading="lazy" decoding="async" width={540} height={960} className="h-full w-full object-cover" />
              </div>
              <p className="type-caption text-ink-2 sm:mt-2.5">
                <span className="num text-ink-3">{at}</span> <b className="font-semibold text-ink">{t(`${step}.title`)}.</b> {t(`${step}.description`, { count })}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
