import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import JsonLd from "@/components/site/JsonLd";
import { SITE_NAME } from "@/lib/site";
import { breadcrumbJsonLd, pageMetadata, softwareApplicationJsonLd } from "@/lib/seo"; // --- seo ---
import { DESKTOP_VERSION, PORTABLE_ASSET, SETUP_ASSET, latestAssetUrl } from "@/lib/desktop/release";
import { appReleaseId } from "@/content/changelogId"; // --- site-nav --- the anchor of this version's notes
import { buttonClass } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation"; // --- legal-copy ---
import { pageLine } from "@/i18n/oneLetterWords"; // --- polish-spacing ---
import { PLANS, formatUsd } from "@/lib/billing/config"; // --- legal-copy --- the price in the free note comes from the plans

/*
 * --- desktop-exe --- The download page of the Windows app: the latest installer and portable EXE from the downloads repository, the
 * requirements, the SmartScreen note (the EXE is unsigned until a code-signing certificate is set up) and what the app adds.
 * --- site-redesign --- the two downloads side by side (the installer first, in the accent), then the requirements and the
 * SmartScreen note, what the app adds as a ruled list with icons, and the privacy note.
 * --- desktop-ai-fix --- the current version under the downloads and that the AI model is a one-time download.
 * --- legal-copy --- under the buttons: that the download is free and what the free version lacks (a watermark; Pro costs the plans'
 * monthly price), and inline Terms and Privacy links; the SmartScreen / Chrome note is honest (unsigned, what the warnings say, how
 * to check the SHA-256 or scan the file); the third-party software and sound notices close the page.
 * --- desktop-autorelease --- the version line is the build-time version (DESKTOP_VERSION): a release bumps it in the same push
 * that deploys the site. GitHub is not involved: the downloads come from jumpingballslive.com's own host (src/lib/desktop/release.ts).
 * --- site-nav --- the version line links to that version's notes on the changelog ("What's new in 1.7.0").
 * --- inline-links --- (round four S1.3) the links inside the text (Terms, Privacy Policy, What's new, VirusTotal) are underlined:
 * their colour alone set them apart from the words around them by 1.73:1, under the 3:1 a colour-only cue needs.
 * --- plate-redesign --- The page in the new design: the title in the page-title step, one sentence, and one solid button,
 * "Download for Windows" (the installer, with the link and the tracking id it had), the version with its notes as a small
 * line under it, then the free note and the Terms. Everything else is a ruled section with a side head, as the home page's:
 * the two downloads as rows (the portable EXE and the checksums are text links), what the app adds as a ruled list (the
 * name in 600, its sentences beside it: the name is the message's first sentence), the requirements as a two-column table,
 * then the warning, privacy and third-party notes as text. No cards, no icon tiles and no tinted box. The page shows no
 * picture of the app and no file size: the repository holds no screenshot of the app, and the build does not know the size.
 */

const REQUIREMENTS = ["os", "gpu", "disk", "ram"] as const;
const FEATURES = ["gpu", "queue", "ai", "library", "postiz"] as const; // --- social-postiz --- posting through the user's Postiz (Pro), every post approved on a card

// --- plate-redesign --- a ruled row (its name beside its text from 640 px), a side-headed section, and a link inside the text
const ruledRow = "grid gap-x-6 gap-y-1 border-t border-line py-3.5 last:border-b sm:grid-cols-[200px_minmax(0,1fr)] sm:items-baseline";
const rowName = "min-w-0 break-words text-base font-semibold leading-[1.35] text-ink";
const rowText = "min-w-0 text-base leading-[1.5] text-ink-2 max-sm:text-[0.9375rem]";
const prose = "max-w-[42rem] text-base leading-[1.5] text-ink-2";
const textLink = "text-link font-medium";
// --- plate-redesign --- (pages review) a link that stands by itself is 44 px tall on a touch screen
const touchLink = "[@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Desktop" });
  const v = { siteName: SITE_NAME };
  return pageMetadata({ locale, path: "/download", title: t("metaTitle", v), description: t("metaDescription", v) }); // --- seo ---
}

export default async function DownloadPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Desktop" });
  const link = await getTranslations({ locale, namespace: "DesktopLink" }); // --- plate-redesign --- the button says what the home page's link says
  const fix = await getTranslations({ locale, namespace: "DesktopAiFix" }); // --- desktop-ai-fix ---
  const whatsNew = await getTranslations({ locale, namespace: "WhatsNew" }); // --- site-nav --- the app's own words for its notes
  const v = { siteName: SITE_NAME };
  // --- seo --- (builders in lib/seo.ts: the version, the release notes link and the date of the newest release come with it) and the trail Home > Download
  const appJsonLd = softwareApplicationJsonLd({ locale, description: t("metaDescription", v), downloadUrl: latestAssetUrl(SETUP_ASSET), version: DESKTOP_VERSION }); // --- desktop-ai-fix ---
  const breadcrumbs = await breadcrumbJsonLd(locale, [{ name: t("badge"), path: "/download" }]);
  // --- plate-redesign --- a feature's message is "Name. What it does.": the name is the row's head
  const features = FEATURES.map((k) => {
    const text = t(`features.${k}`);
    const cut = text.indexOf(". ");
    return { k, name: cut > 0 ? text.slice(0, cut) : text, text: cut > 0 ? text.slice(cut + 2) : "" };
  });
  return (
    <div className="min-h-screen bg-bg text-ink">
      <JsonLd data={appJsonLd} />
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main id="content" data-testid="download-page">
        <div className="site-container pb-12 pt-10 sm:pt-14 lg:pb-16 lg:pt-16">
          <header>
            <h1 className="type-d2 text-ink">{t("title", v)}</h1>
            <p className="type-lede mt-5 max-w-[34em] text-ink-2">{t("intro")}</p>
          </header>
          <div className="mt-8 flex flex-col items-start gap-x-6 gap-y-4 sm:flex-row sm:items-center">
            <a href={latestAssetUrl(SETUP_ASSET)} className={buttonClass({ variant: "primary", size: "xl", className: "max-sm:w-full" })} data-testid="download-setup" data-track="download_click" data-track-kind="setup" rel="nofollow">
              {link("heroButton")}
            </a>
            {/* --- desktop-ai-fix --- the version, the one-time model download, and the manual step for 1.0.2 installs */}
            <div className="type-small max-w-[30rem] text-ink-2" data-testid="download-notes">
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="num font-medium text-ink" data-testid="download-version">
                  {fix("downloadVersion", { version: DESKTOP_VERSION })}
                </span>
                <Link href={`/changelog#${appReleaseId(DESKTOP_VERSION)}`} className={`${textLink} ${touchLink}`} data-testid="download-whats-new">
                  {pageLine(locale, whatsNew("title", { version: DESKTOP_VERSION })) /* --- polish-spacing --- */}
                </Link>
              </p>
              <p className="mt-0.5">{pageLine(locale, fix("downloadModelNote"))}</p>
            </div>
          </div>
          {/* --- legal-copy --- what the download costs and what the free version lacks, and the Terms and Privacy links right under the buttons */}
          <div className="type-small mt-6 max-w-[42rem] space-y-1 text-pretty text-ink-2" data-testid="download-terms">
            <p data-testid="download-free-note">{t("setupNote", { price: formatUsd(PLANS.monthly.usd, locale) })}</p>
            <p data-testid="download-legal">
              {t.rich("setupLegal", {
                terms: (chunks) => <Link href="/terms" className={textLink}>{chunks}</Link>,
                privacy: (chunks) => <Link href="/privacy" className={textLink}>{chunks}</Link>,
              })}
            </p>
          </div>
        </div>

        <section className="border-t border-line" aria-labelledby="dl-files">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="dl-files" className="type-h2 text-ink">
                {t("filesTitle")}
              </h2>
            </div>
            <div className="home-main">
              <ul>
                <li className={ruledRow}>
                  <h3 className={rowName}>{t("setupTitle")}</h3>
                  <p className={rowText}>{t("setupBody")}</p>
                </li>
                <li className={ruledRow}>
                  <h3 className={rowName}>{t("portableTitle")}</h3>
                  <div className={rowText}>
                    <p>{t("portableBody")}</p>
                    <a href={latestAssetUrl(PORTABLE_ASSET)} className={`${textLink} mt-1.5 inline-flex items-center text-ink [@media(pointer:coarse)]:min-h-11`} data-testid="download-portable" data-track="download_click" data-track-kind="portable" rel="nofollow">
                      {t("portableButton")}
                    </a>
                  </div>
                </li>
              </ul>
              <p className="type-small mt-4 text-ink-2">
                <a href={latestAssetUrl("SHA256SUMS.txt")} className={`${textLink} inline-flex items-center [@media(pointer:coarse)]:min-h-11`} data-testid="download-checksums" data-track="download_click" data-track-kind="checksums" rel="nofollow">
                  {t("checksums")}
                </a>
              </p>
            </div>
          </div>
        </section>

        <section className="border-t border-line" aria-labelledby="dl-features">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="dl-features" className="type-h2 text-ink">
                {t("featuresTitle")}
              </h2>
            </div>
            <ul className="home-main">
              {features.map(({ k, name, text }) => (
                <li key={k} className={ruledRow}>
                  <h3 className={rowName}>{name}</h3>
                  <p className={rowText}>{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t border-line" aria-labelledby="dl-requirements">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="dl-requirements" className="type-h2 text-ink">
                {t("requirementsTitle")}
              </h2>
            </div>
            <ul className="home-main" data-testid="download-requirements">
              {REQUIREMENTS.map((k) => (
                <li key={k} className={ruledRow}>
                  <span className={rowName}>{t(`requirementNames.${k}`)}</span>
                  <span className={rowText}>{t(`requirements.${k}`)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t border-line" data-testid="download-smartscreen" aria-labelledby="dl-smartscreen">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="dl-smartscreen" className="type-h2 text-ink">
                {t("smartScreenTitle")}
              </h2>
            </div>
            <div className="home-main space-y-3">
              <p className={prose}>{t("smartScreenBody")}</p>
              {/* --- legal-copy --- the file can be checked before it is run: its SHA-256 against the checksums, or a VirusTotal scan */}
              <p className={prose}>
                {t.rich("smartScreenVerify", {
                  virustotal: (chunks) => (
                    <a href="https://www.virustotal.com/gui/home/search" target="_blank" rel="noopener noreferrer" className={textLink}>
                      {chunks}
                    </a>
                  ),
                })}
              </p>
              <p className={prose}>{t("smartScreenSteps")}</p>
            </div>
          </div>
        </section>

        <section className="border-t border-line" aria-labelledby="dl-privacy">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="dl-privacy" className="type-h2 text-ink">
                {t("privacyTitle")}
              </h2>
            </div>
            <div className="home-main">
              <p className={prose}>{t("privacyBody")}</p>
            </div>
          </div>
        </section>

        {/* --- legal-copy --- ffmpeg (GPL v3), Electron / Chromium / llama.cpp and the model licences, and where the built-in sounds come from */}
        <section className="border-t border-line" aria-labelledby="dl-notices" data-testid="download-notices">
          <div className="site-container home-section">
            <div className="home-side">
              <h2 id="dl-notices" className="type-h2 text-ink">
                {t("privacyNoticesTitle")}
              </h2>
            </div>
            <div className="home-main space-y-3">
              <p className={prose}>{t("privacyNoticesFfmpeg")}</p>
              <p className={prose}>{t("privacyNoticesOther")}</p>
              <p className={prose}>{t("privacyAudio")}</p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
