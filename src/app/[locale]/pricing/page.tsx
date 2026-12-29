import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import JsonLd from "@/components/site/JsonLd";
import { ClaimPanel, LicencePanel, PasteKeyForm, PricingPlans, PricingTestMode, RestoreForm } from "@/components/billing/PricingClient";
import StudioLink from "@/components/site/StudioLink"; // --- play-on-arrival ---
import { buttonClass } from "@/components/ui/Button";
import { pageClientNamespaces, pickMessages } from "@/i18n/clientMessages";
import { PLANS, formatUsd } from "@/lib/billing/config";
import { SITE_NAME, assetPath } from "@/lib/site";
import { breadcrumbJsonLd, pageMetadata, productJsonLd } from "@/lib/seo"; // --- seo ---
import { SUPPORT_EMAIL } from "@/lib/operator"; // --- go-live-kit ---
import { Link } from "@/i18n/navigation"; // --- go-live-kit --- the refunds note links the terms

/*
 * --- paywall-gate --- The pricing page: what plays for free and what Pro adds (--- free-watermark --- everyone makes videos;
 * Free's carry a watermark, Pro's do not, and Publish is Pro), the two plans with their pay buttons, the purchase a checkout
 * returns with (?claim=…&ref=…), this browser's licence with Manage subscription and its receipt reference, Restore
 * purchase and Paste a licence key. The static parts render here; the live ones are client components
 * (components/billing/PricingClient.tsx) with the Billing namespace (i18n/clientMessages.ts).
 * --- inline-links --- (round four S1.3) the refund note's link to the terms is underlined: its colour alone was 1.73:1 against
 * the words around it.
 * --- plate-redesign --- The page in the new design: the title in the page-title step and the lede, then the plans as three
 * ruled columns on one grid (Free: $0 and the outlined way into the studio, this page's own column; Pro monthly and Pro
 * yearly with their pay buttons, PlanCards.tsx) with the email field and the small print under them, and beside the plans
 * from 1280 px (under them below) a plate with its caption: a real crop of a free clip's frame, so the watermark is shown
 * and not only described. Then four ruled sections with a side head, as the home page's: Free and Pro as a table in words
 * ("Included", "With watermark", "No watermark", "Not included": no ticks), this browser's licence, Restore purchase, and
 * Good to know in two columns. The page's one solid button is the yearly plan's Pay by card. Every price, period and legal
 * sentence, every pay button with its flow, and every test hook are the same as before.
 */

const PLAY_ROWS = ["modes", "sound", "finder", "presets", "gallery", "editor"] as const;
const CREATE_ROWS = ["record", "fastExport", "batch", "bot", "publish", "postiz", "desktop"] as const; // --- social-postiz --- postiz: the Windows app's posting through Postiz, Pro only
/** --- free-watermark --- the video-making rows Free has too – with the watermark (Publish stays Pro). */
const WATERMARKED_ROWS: readonly string[] = ["record", "fastExport", "batch", "bot", "desktop"];
const NOTES = ["renew", "refunds" /* --- go-live-kit --- */, "crypto", "licence", "devices", "watermark" /* --- free-watermark --- */] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Billing" });
  const description = t("metaDescription", { siteName: SITE_NAME, monthly: formatUsd(PLANS.monthly.usd, locale), yearly: formatUsd(PLANS.yearly.usd, locale) });
  return pageMetadata({ locale, path: "/pricing", title: t("metaTitle", { siteName: SITE_NAME }), description }); // --- seo ---
}

/**
 * --- plate-redesign --- The plate beside the plans: public/home/<locale>/classic-middle.webp, 540 × 960, a frame of a free export of
 * Classic (the home page's "How a clip is made" shows it whole, HowItWorks.tsx), cropped to the part that carries the
 * watermark's badge: 300 × 400 px of it from (0, 420), so the picture stands 1.8 plates wide and 1.05 plate heights up.
 * When the frame is rendered again in a new look, the badge must still lie inside this crop.
 */
const markFrame = (locale: string) => `/home/${locale}/classic-middle.webp`;

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Billing" });
  const clientMessages = pickMessages(await getMessages(), pageClientNamespaces("/pricing"));
  // --- seo --- (builders in lib/seo.ts) the product with its two offers, and the trail Home > Pricing
  const offersJsonLd = productJsonLd({
    locale,
    description: t("lede"),
    offers: (["monthly", "yearly"] as const).map((plan) => ({ name: t(`plan.${plan}`), usd: PLANS[plan].usd, duration: plan === "monthly" ? ("P1M" as const) : ("P1Y" as const) })),
  });
  const breadcrumbs = await breadcrumbJsonLd(locale, [{ name: t("eyebrow"), path: "/pricing" }]);
  // --- plate-redesign --- the table's cells: a ruled row, the words of a column, and the head of a column or a group
  const row = "border-b border-line";
  const cell = "py-3 pl-3 align-top sm:pl-6";
  const head = "type-small pb-2 text-left font-normal text-ink-3";
  const group = "type-small pb-2 pt-6 text-left font-normal text-ink-3";
  // --- plate-redesign --- the title's two sentences each start their own line, as the home title's do (balanced as one text,
  // the Polish and Spanish lines broke inside "marca de agua" and "znakiem wodnym", and the second sentence began mid-line)
  const [first, second] = t("title").split(/(?<=\.) /);
  const included = <span className="text-ink">{t("compare.included")}</span>;
  return (
    <NextIntlClientProvider messages={clientMessages}>
      <div className="min-h-screen bg-bg text-ink">
        <JsonLd data={offersJsonLd} />
        <JsonLd data={breadcrumbs} />
        <Navbar />
        <main id="content" data-testid="pricing-page">
          <div className="site-container pb-14 pt-10 sm:pt-14 lg:pb-20 lg:pt-16">
            <header>
              <h1 className="type-d2 max-w-[11em] text-ink">
                <span className="block text-balance">{first}</span> <span className="block text-balance">{second}</span>
              </h1>
              <p className="type-lede mt-6 max-w-[34em] text-ink-2">{t("lede")}</p>
            </header>
            <PricingTestMode />
            <ClaimPanel />

            <section id="plans" className="mt-10 grid scroll-mt-[calc(var(--site-header-h)+1rem)] gap-x-6 gap-y-10 lg:mt-12 xl:grid-cols-12" aria-labelledby="pricing-plans">
              <h2 id="pricing-plans" className="sr-only">
                {t("plansTitle")}
              </h2>
              <div className="min-w-0 xl:col-span-9">
                <PricingPlans
                  lead={
                    <section className="plan-col" aria-labelledby="pricing-free" data-testid="plan-free">
                      <h3 id="pricing-free" className="plan-name">
                        {t("compare.free")}
                      </h3>
                      <p className="plan-price">
                        <span>{formatUsd(0, locale)}</span>
                      </p>
                      <p className="plan-note">{t("plan.freeNote")}</p>
                      <div className="plan-pay">
                        <StudioLink href="/simulator" className={buttonClass({ variant: "secondary", size: "lg", block: true, wrap: true })} data-testid="pricing-open-studio">
                          {t("claim.openStudio")}
                        </StudioLink>
                      </div>
                    </section>
                  }
                />
              </div>
              {/* --- watermark-everywhere --- free simulations carry the mark on the canvas too, and Pro removes it from both.
                  --- plate-redesign --- the sentence is the caption of a free clip's frame, cropped to its watermark
                  (pages review: on a phone the plate is as wide as the column, as every plate there is) */}
              <figure className="grid min-w-0 content-start gap-x-6 gap-y-3 sm:grid-cols-[240px_minmax(0,1fr)] xl:col-span-3 xl:grid-cols-1" data-testid="pricing-watermark">
                <span className="relative block aspect-[3/4] w-full overflow-hidden bg-plate">
                  {/* (the caption says what the picture shows) */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetPath(markFrame(locale))} alt="" width={540} height={960} loading="eager" decoding="async" className="absolute left-0 top-[-105%] h-auto w-[180%] max-w-none" />
                </span>
                <figcaption className="type-caption max-w-[34em] text-ink-2">
                  <b className="font-semibold text-ink">{t("markFigure")}</b> {t("liveMark", { siteName: SITE_NAME })}
                </figcaption>
              </figure>
            </section>
          </div>

          <section className="border-t border-line" aria-labelledby="pricing-compare">
            <div className="site-container home-section">
              <div className="home-side">
                <h2 id="pricing-compare" className="type-h2 text-ink">
                  {t("compare.title")}
                </h2>
                <p className="home-side-text">{t("why")}</p>
              </div>
              {/* relative: the table's sr-only labels are absolutely positioned and would otherwise escape this scroller and widen the page on a phone */}
              {/* --- site-nav --- a tab stop with a name: on a phone the table scrolls sideways, and the arrow keys must reach it */}
              <div className="home-main">
                <div className="relative overflow-x-auto" tabIndex={0} role="group" aria-labelledby="pricing-compare">
                  {/* --- pricing-phone --- (round five sweep) under 640 px the table is as wide as the page and its Free and Pro columns
                    narrower, the feature names wrapping: at 480 px wide it showed a phone the names alone, Free and Pro off the screen */}
                  <table className="w-full table-fixed border-collapse text-left text-md sm:min-w-[480px] sm:text-base" data-testid="pricing-compare">
                    <caption className="sr-only">{t("compare.title")}</caption>
                    <colgroup>
                      <col />
                      <col className="w-[27%] sm:w-[22%]" />
                      <col className="w-[27%] sm:w-[22%]" />
                    </colgroup>
                    <thead>
                      <tr className="border-b border-ink">
                        <th scope="col" className={head}>
                          {t("compare.feature")}
                        </th>
                        <th scope="col" className={`${head} pl-3 sm:pl-6`}>
                          {t("compare.free")}
                        </th>
                        <th scope="col" className={`${head} pl-3 sm:pl-6`}>
                          {t("compare.pro")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-ink">
                        <th scope="rowgroup" colSpan={3} className={group}>
                          {t("compare.playTitle")}
                        </th>
                      </tr>
                      {PLAY_ROWS.map((k) => (
                        <tr key={k} className={row} data-compare-row={k} data-compare-free="1">
                          <th scope="row" className="py-3 align-top font-normal text-ink">
                            {t(`compare.play.${k}`)}
                          </th>
                          <td className={cell}>{included}</td>
                          <td className={cell}>{included}</td>
                        </tr>
                      ))}
                      <tr className="border-b border-ink">
                        <th scope="rowgroup" colSpan={3} className={`${group} pt-8`}>
                          {t("compare.createTitle")}
                        </th>
                      </tr>
                      {CREATE_ROWS.map((k) => {
                        const watermarked = WATERMARKED_ROWS.includes(k); // --- free-watermark --- Free makes it too, watermarked
                        return (
                          <tr key={k} className={row} data-compare-row={k} data-compare-free={watermarked ? "watermark" : "0"}>
                            <th scope="row" className="py-3 align-top font-normal text-ink">
                              {t(`compare.create.${k}`)}
                            </th>
                            <td className={cell}>{watermarked ? <span className="text-ink">{t("compare.withWatermark")}</span> : <span className="text-ink-3">{t("compare.notIncluded")}</span>}</td>
                            <td className={cell}>{watermarked ? <b className="font-semibold text-ink">{t("compare.noWatermark")}</b> : included}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          <section id="account" className="scroll-mt-[var(--site-header-h)] border-t border-line" aria-labelledby="pricing-account">
            <div className="site-container home-section">
              <div className="home-side">
                <h2 id="pricing-account" className="type-h2 text-ink">
                  {t("manage.title")}
                </h2>
              </div>
              <div className="home-main">
                <LicencePanel />
              </div>
            </div>
          </section>

          <section id="restore" className="scroll-mt-[var(--site-header-h)] border-t border-line" aria-labelledby="pricing-restore">
            <div className="site-container home-section">
              <div className="home-side">
                <h2 id="pricing-restore" className="type-h2 text-ink">
                  {t("restore.title")}
                </h2>
              </div>
              <div className="home-main">
                <RestoreForm />
                <PasteKeyForm />
              </div>
            </div>
          </section>

          <section className="border-t border-line" aria-labelledby="pricing-notes">
            <div className="site-container home-section">
              <div className="home-side">
                <h2 id="pricing-notes" className="type-h2 text-ink">
                  {t("notes.title")}
                </h2>
              </div>
              <ul className="home-main gap-x-12 md:columns-2">
                {NOTES.map((k) => (
                  // --- plate-redesign --- (pages review) text-pretty: the refund note's link never ends up alone on a last line
                  <li key={k} className="mb-4 break-inside-avoid text-base leading-[1.5] text-pretty text-ink-2">
                    {t(`notes.${k}`)}
                    {/* --- go-live-kit --- the refund rule in full is in the terms */}
                    {k === "refunds" && (
                      <>
                        {" "}
                        <Link href="/terms#refunds" className="text-link font-medium" data-testid="pricing-refunds-terms">
                          {t("notes.termsLink")}
                        </Link>
                      </>
                    )}
                  </li>
                ))}
                {/* --- go-live-kit --- the support address, when the repository variable SUPPORT_EMAIL is set */}
                {SUPPORT_EMAIL && <li className="mb-4 break-inside-avoid text-base leading-[1.5] text-ink-2">{t("notes.support", { email: SUPPORT_EMAIL })}</li>}
              </ul>
            </div>
          </section>
        </main>
        <Footer />
      </div>
    </NextIntlClientProvider>
  );
}
