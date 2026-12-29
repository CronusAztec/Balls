import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import ProseLayout from "@/components/site/ProseLayout";
import CopyButton from "@/components/site/CopyButton";
import JsonLd from "@/components/site/JsonLd";
import { Link } from "@/i18n/navigation";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { SITE_NAME, assetPath } from "@/lib/site";
import { PWA_THEME_COLOR } from "@/lib/pwa";
import { CLIP } from "@/lib/clipLook"; // --- plate-redesign --- the clip's colours, as the renderers read them
import { MODE_CARD_ORDER } from "@/lib/modes";
import { PLANS, yearlySavingPercent } from "@/lib/billing/config";
import { faqPrices } from "@/lib/faqValues";
import { DESKTOP_VERSION } from "@/lib/desktop/release";
import { BUILD_VERSION } from "@/lib/buildInfo";
import { LEGAL_NAME, SUPPORT_EMAIL } from "@/lib/operator";
import { CHANGELOG, formatChangelogDate } from "@/content/changelog";

/*
 * --- press --- The press page (/press): what a writer needs in one place, as a static server page with no client component. The
 * fact sheet (what it is, platforms, the number of modes, export sizes, the free version, the Pro prices from the billing config,
 * the first release, the website build label and the Windows app version, the operator and the contact), the description in three
 * lengths (the word counts are measured from the text, never typed), the logo files that already ship with the site (public/icon.svg,
 * public/icons/*.png and the home page's social card, so nothing new is bundled or precached) with the brand colours, the rules for
 * using the name, a note that Fight League names and footage are not part of the kit, and the contact: the operator's e-mail
 * when NEXT_PUBLIC_SUPPORT_EMAIL is set, else the feedback page. The text is the Press namespace; every number and name is read
 * from the code (tests/pressPage.test.ts). docs/ADS.md and docs/ads/copy.json hold the ad kit.
 * --- plate-redesign --- A prose page: ruled lists and tables in the reading column, no cards. The fact sheet and the three
 * descriptions are ruled rows with their label beside them, a logo file is a square plate with its name under it (the name
 * is the download), and the colours are a ruled table of a square, a name and a value: the paper, the ink and the plate,
 * then the clip's set of eight in its order. The two limes are gone with the old look. Each description has a Copy button
 * (a small client component that gets its words as props), and the website's version stands without its commit.
 */

/** The text colour of the site (`--color-ink` in globals.css, tests/pressPage.test.ts compares the two): the only swatch that is not a code constant. */
const INK = "#121214"; // --- plate-redesign --- the ink on paper (it was the old dark look's)

const LENGTHS = ["short", "medium", "long"] as const;

// --- plate-redesign --- a section's head (the row-title step), the reading text, a ruled row (its name beside its text from
// 640 px), a text link, and a logo file's square plate with the file's name under it
const h2 = "type-h3 text-ink";
const body = "text-[1.0625rem] leading-[1.53] text-ink-2";
const ruledRow = "grid gap-x-6 gap-y-1 border-b border-line py-3.5 sm:grid-cols-[10.5rem_minmax(0,1fr)] sm:items-baseline";
const rowName = "min-w-0 break-words text-[0.9375rem] font-semibold leading-[1.47] text-ink";
const rowText = "min-w-0 text-base leading-[1.5] text-ink-2";
const textLink = "text-link font-medium";
// --- plate-redesign --- (pages review) a link that stands by itself is 44 px tall on a touch screen
const touchLink = "[@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center";
const plate = "flex aspect-square items-center justify-center overflow-hidden bg-surface-1";
const plateName = "mt-2.5 block text-[0.9375rem] font-semibold leading-[1.35] text-ink decoration-2 underline-offset-4 group-hover:underline";

/** The logo files, in the order they are shown: the file under public/, the label key, the picture's box. */
const FILES = [
  { path: "/icon.svg", label: "fileSvg", kind: "mark" },
  { path: "/icons/icon-512.png", label: "filePng512", kind: "mark" },
  { path: "/icons/icon-192.png", label: "filePng192", kind: "mark" },
] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Press" });
  const v = { siteName: SITE_NAME };
  return pageMetadata({ locale, path: "/press", title: t("metaTitle", v), description: t("metaDescription", v) }); // --- seo ---
}

/** A file's name with its size in one piece: "PNG 512 × 512" never breaks across two lines. */
const keepSize = (name: string) => name.replace(/PNG \d+ × \d+/, (size) => size.replace(/ /g, "\u00a0"));

/** How many words a text has once its placeholders are filled (what the label of a description says). */
const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export default async function PressPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Press" });
  const site = await getTranslations({ locale, namespace: "SiteRedesign" });
  const v = { siteName: SITE_NAME };
  const prices = faqPrices(locale);
  const values = { ...v, count: MODE_CARD_ORDER.length, ...prices, percent: yearlySavingPercent(PLANS) };
  const firstSite = [...CHANGELOG].reverse().find((r) => r.product === "site");
  const link = (href: string) =>
    function RichLink(chunks: React.ReactNode) {
      return (
        <Link href={href} className={textLink}>
          {chunks}
        </Link>
      );
    };
  const anchor = (href: string) =>
    function RichAnchor(chunks: React.ReactNode) {
      return (
        <a href={href} className={textLink}>
          {chunks}
        </a>
      );
    };
  const contactLink = SUPPORT_EMAIL ? (
    <a href={`mailto:${SUPPORT_EMAIL}`} className={`${textLink} ${touchLink}`} data-testid="press-contact-email">
      {SUPPORT_EMAIL}
    </a>
  ) : (
    <Link href="/feedback" className={`${textLink} ${touchLink}`} data-testid="press-contact-feedback">
      {t("facts.contactFeedback")}
    </Link>
  );
  const facts: [string, React.ReactNode][] = [
    [t("facts.whatLabel"), t("facts.whatValue")],
    [t("facts.platformsLabel"), t("facts.platformsValue")],
    [t("facts.modesLabel"), t("facts.modesValue", values)],
    [t("facts.exportLabel"), t("facts.exportValue")],
    [t("facts.languagesLabel"), t("facts.languagesValue")],
    [t("facts.freeLabel"), t("facts.freeValue")],
    [t("facts.priceLabel"), t("facts.priceValue", values)],
    ...(firstSite ? ([[t("facts.releasedLabel"), <time key="released" dateTime={firstSite.date}>{formatChangelogDate(firstSite.date, locale)}</time>]] as [string, React.ReactNode][]) : []),
    [t("facts.websiteLabel"), <span key="website" className="num" data-testid="press-website-version">{`v${BUILD_VERSION}`}</span>],
    [t("facts.appLabel"), <span key="app" className="num" data-testid="press-app-version">{DESKTOP_VERSION}</span>],
    ...(LEGAL_NAME ? ([[t("facts.operatorLabel"), LEGAL_NAME]] as [string, React.ReactNode][]) : []),
    [t("facts.contactLabel"), contactLink],
  ];
  // the pages' two colours and the plate, then the clip's set of eight in its order (lib/clipLook.ts CLIP_SET)
  const swatches = [
    { label: t("brand.colourPaper"), hex: PWA_THEME_COLOR },
    { label: t("brand.colourInk"), hex: INK },
    { label: t("brand.colourPlate"), hex: CLIP.ground },
    { label: t("brand.colourVermilion"), hex: CLIP.vermilion },
    { label: t("brand.colourCobalt"), hex: CLIP.cobalt },
    { label: t("brand.colourAmber"), hex: CLIP.amber },
    { label: t("brand.colourViridian"), hex: CLIP.viridian },
    { label: t("brand.colourBone"), hex: CLIP.bone },
    { label: t("brand.colourViolet"), hex: CLIP.violet },
    { label: t("brand.colourRose"), hex: CLIP.rose },
    { label: t("brand.colourTeal"), hex: CLIP.teal },
  ];
  const sections = [
    { id: "facts", label: t("facts.title") },
    { id: "about", label: t("about.title") },
    { id: "brand", label: t("brand.title") },
    { id: "usage", label: t("usage.title") },
    { id: "not-included", label: t("notIncluded.title") },
    { id: "contact", label: t("contact.title") },
  ];
  const breadcrumbs = await breadcrumbJsonLd(locale, [{ name: t("badge"), path: "/press" }]); // --- seo --- Home > Press
  return (
    <>
      <JsonLd data={breadcrumbs} />
      <ProseLayout
        title={t("title", v)}
        lede={t("intro")}
        meta={
          <span data-testid="press-versions">
            {t("metaWebsite", { label: `v${BUILD_VERSION}` })} · {t("metaApp", { version: DESKTOP_VERSION })}
          </span>
        }
        toc={sections}
        tocLabel={site("prose.onThisPage")}
        plain
        testId="press-page"
      >
        <div className="space-y-14">
          <section id="facts" aria-labelledby="press-facts" className="scroll-mt-24">
            <h2 id="press-facts" className={h2}>
              {t("facts.title")}
            </h2>
            <dl className="mt-4 border-t border-ink" data-testid="press-facts">
              {facts.map(([label, value]) => (
                <div key={label} className={ruledRow}>
                  <dt className={rowName}>{label}</dt>
                  <dd className={rowText}>{value}</dd>
                </div>
              ))}
            </dl>
            <p className={`${body} mt-5`}>{t.rich("facts.note", { changelog: link("/changelog"), download: link("/download") })}</p>
          </section>

          <section id="about" aria-labelledby="press-about" className="scroll-mt-24">
            <h2 id="press-about" className={h2}>
              {t("about.title")}
            </h2>
            <p className={`${body} mt-3`}>{t("about.intro")}</p>
            <ul className="mt-4 border-t border-ink" data-testid="press-boilerplate">
              {LENGTHS.map((length) => {
                const text = t(`about.${length}`, values);
                return (
                  <li key={length} className={ruledRow} data-testid={`press-boilerplate-${length}`}>
                    <p id={`press-${length}`} className={rowName}>{t(`about.${length}Label`, { words: countWords(text) })}</p>
                    <p className={`${rowText} select-all`}>{text}</p>
                    <CopyButton text={text} label={t("about.copy")} copied={t("about.copied")} describedBy={`press-${length}`} variant="secondary" className="mt-2 mb-1 justify-self-start sm:col-start-2" />
                  </li>
                );
              })}
            </ul>
          </section>

          <section id="brand" aria-labelledby="press-brand" className="scroll-mt-24">
            <h2 id="press-brand" className={h2}>
              {t("brand.title")}
            </h2>
            <p className={`${body} mt-3`}>{t("brand.intro")}</p>
            <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4" data-testid="press-downloads">
              {FILES.map((file) => (
                <li key={file.path}>
                  <a href={assetPath(file.path)} download className="group block">
                    <span className={plate}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={assetPath(file.path)} alt={t("brand.logoAlt", v)} width={64} height={64} className="h-16 w-16" />
                    </span>
                    <span className={plateName}>{keepSize(t(`brand.${file.label}`))}</span>
                  </a>
                </li>
              ))}
              <li>
                <a href={assetPath(`/og/${locale}/home.png`)} download className="group block">
                  <span className={plate}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={assetPath(`/og/${locale}/home.png`)} alt={t("brand.cardAlt", v)} width={1200} height={630} loading="lazy" className="h-auto w-full" />
                  </span>
                  <span className={plateName}>{keepSize(t("brand.fileCard"))}</span>
                </a>
              </li>
            </ul>
            <p className="type-small mt-4 text-ink-2">{t("brand.filesNote")}</p>
            <h3 className="type-h3 mt-10 text-ink">{t("brand.coloursTitle")}</h3>
            <ul className="mt-3 border-t border-ink" data-testid="press-colours">
              {swatches.map((swatch) => (
                <li key={swatch.hex} className="grid grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)] items-center gap-x-6 border-b border-line py-2.5">
                  <span className="flex min-w-0 items-center gap-3 text-[0.9375rem] font-semibold text-ink">
                    <span className="h-6 w-6 shrink-0 outline outline-1 -outline-offset-1 outline-line-strong" style={{ backgroundColor: swatch.hex }} />
                    {swatch.label}
                  </span>
                  <span className="num text-base text-ink-2">{swatch.hex}</span>
                </li>
              ))}
            </ul>
          </section>

          <section id="usage" aria-labelledby="press-usage" className="scroll-mt-24">
            <h2 id="press-usage" className={h2}>
              {t("usage.title")}
            </h2>
            <ul className="mt-4 border-t border-ink" data-testid="press-usage">
              {(t.raw("usage.items") as string[]).map((_, i) => (
                <li key={i} className={`${rowText} border-b border-line py-3.5`}>
                  {t(`usage.items.${i}`, v)}
                </li>
              ))}
            </ul>
          </section>

          <section id="not-included" aria-labelledby="press-not-included" className="scroll-mt-24" data-testid="press-not-included">
            <h2 id="press-not-included" className={h2}>
              {t("notIncluded.title")}
            </h2>
            <p className={`${body} mt-3`}>{t.rich("notIncluded.body", { contact: anchor("#contact") })}</p>
          </section>

          <section id="contact" aria-labelledby="press-contact" className="scroll-mt-24" data-testid="press-contact">
            <h2 id="press-contact" className={h2}>
              {t("contact.title")}
            </h2>
            <p className={`${body} mt-3`}>
              {SUPPORT_EMAIL
                ? t.rich("contact.withEmail", { email: SUPPORT_EMAIL, mail: (chunks) => <a href={`mailto:${SUPPORT_EMAIL}`} className={textLink}>{chunks}</a> })
                : t.rich("contact.withoutEmail", { ...v, feedback: link("/feedback") })}
            </p>
            {LEGAL_NAME && <p className={`${body} mt-2`}>{t("contact.operator", { ...v, name: LEGAL_NAME })}</p>}
          </section>
        </div>
      </ProseLayout>
    </>
  );
}
