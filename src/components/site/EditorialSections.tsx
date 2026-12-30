import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { IconArrowRight } from "@/components/ui/icons";
import Accordion from "./Accordion";

/*
 * The guide under the studio: four tips and the troubleshooting rows. --- copy-pass --- the physics block and the mode list
 * were removed (the mode picker and the landing cards carry each mode's one-liner, Modes.<id>.description).
 * --- plate-redesign --- Two sections of the home page's kind: the title in the side column, three of twelve, and the rows
 * in the main one, under a hairline. No label stands over a title any more (the two `…Badge` messages stay in the
 * catalogue, unread), a tip's number is a plain figure, and the way to the feedback page is an underlined text link.
 */
export default function EditorialSections() {
  const t = useTranslations("Editorial");
  const guide = useTranslations("TikTokBallVideos"); // --- sourced-guide ---
  const tips = ["FindSimulation", "TextHooks", "ClipLength", "Speed"];
  const troubles = ["Export", "Audio", "Speed", "Settings", "Midi"];
  const block = "home-section border-t border-line";
  const head = (id: string, title: string, more?: ReactNode) => (
    <div className="home-side lg:sticky lg:top-24 lg:self-start">
      <h2 id={id} className="type-h2 text-ink">
        {title}
      </h2>
      {more}
    </div>
  );
  return (
    <div className="site-container" data-testid="studio-guide">
      <section className={block} aria-labelledby="guide-tips">
        {/* --- sourced-guide --- the way from the studio to the guide with the platforms' own words and their dates */}
        {head(
          "guide-tips",
          t("tipsTitle"),
          <Link href="/tiktok-ball-videos" className="home-side-link" data-testid="studio-guide-sources">
            {guide("link")}
            <IconArrowRight size={16} />
          </Link>,
        )}
        <ol className="home-main grid grid-cols-1 gap-x-6 md:grid-cols-2">
          {tips.map((tip, i) => (
            <li key={tip} className="flex gap-4 border-t border-line py-5">
              <span className="num w-6 shrink-0 text-base text-ink-3" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3 className="text-base font-semibold text-ink">{t(`tip${tip}Title`)}</h3>
                <p className="mt-1 text-[0.9375rem] leading-[1.47] text-ink-2">{t(`tip${tip}Body`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className={block} aria-labelledby="guide-trouble">
        {head("guide-trouble", t("troubleTitle"))}
        <div className="home-main">
        <Accordion
          items={[
            ...troubles.map((k) => ({ question: t(`trouble${k}Q`), answer: <p>{t(`trouble${k}A`)}</p> })),
            {
              question: t("troubleStuckQ"),
              answer: (
                <p>
                  <Link href="/feedback" className="text-link font-medium">
                    {t("troubleStuckA")}
                  </Link>
                </p>
              ),
            },
          ]}
        />
        </div>
      </section>
    </div>
  );
}
