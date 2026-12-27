import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import AccountPanel from "@/components/account/AccountPanel";
import { pageClientNamespaces, pickMessages } from "@/i18n/clientMessages";
import { pageMetadata } from "@/lib/seo"; // --- seo ---
import { SITE_NAME } from "@/lib/site";

/*
 * --- user-accounts --- The account page: create an account or sign in, and connect any number of TikTok, Instagram and
 * YouTube accounts for the browser studio's relay. The same static page serves the website and the Windows app (app://), where
 * --- social-postiz --- the channels are connected in Postiz instead and the panel's callout says so. It is personal, so it is
 * left out of the search index and the sitemap; the live part is components/account/AccountPanel.tsx (the Account namespace).
 * --- plate-redesign --- The title in the page-title step and the lede, with no label over them; the panel under it is a
 * ruled list of sections.
 */

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Account" });
  return pageMetadata({ locale, path: "/account", title: t("metaTitle", { siteName: SITE_NAME }), description: t("metaDescription"), noindex: true }); // --- seo ---
}

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Account" });
  const clientMessages = pickMessages(await getMessages(), pageClientNamespaces("/account"));
  return (
    <NextIntlClientProvider messages={clientMessages}>
      <div className="min-h-screen bg-bg text-ink">
        <Navbar />
        <main id="content" className="site-container pb-12 pt-10 sm:pb-16 sm:pt-14 lg:pb-20 lg:pt-16" data-testid="account-page">
          <header className="max-w-[760px]">
            <h1 className="type-d2 text-ink">{t("title")}</h1>
            <p className="type-lede mt-5 text-ink-2">{t("lede")}</p>
            <p className="mt-3 text-base leading-[1.5] text-ink-3">{t("free")}</p>
          </header>
          <div className="mt-10 sm:mt-12">
            <AccountPanel />
          </div>
        </main>
        <Footer />
      </div>
    </NextIntlClientProvider>
  );
}
