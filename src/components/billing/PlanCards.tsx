"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { buttonClass } from "@/components/ui/Button";
import PageField, { fieldError, focusField, pageInputClass } from "@/components/site/PageField";
import { cx } from "@/components/ui/cx";
import { isEmail, pricingReturnUrl } from "@/lib/billing/api";
import { PLAN_IDS, PROVIDERS, formatUsd, plansFromConfig, yearlySavingPercent, type Plan, type Provider } from "@/lib/billing/config";
import { useEntitlement } from "@/lib/billing/entitlement";
import { isDesktopApp } from "@/lib/desktop/bridge";
import { rememberCheckoutFrom, sessionStore } from "@/lib/billing/returnTo";
import { assetPath } from "@/lib/site"; // --- legal-copy ---
import { track } from "@/lib/analytics/track"; // --- analytics ---
import { refusalOf } from "./refusal"; // --- plate-redesign ---
import { siteBaseUrl, useBilling } from "./useBilling";

/*
 * --- paywall-gate --- The two Pro plans side by side – $6.99 a month and $49 a year ("save 42%") – each with the pay buttons
 * of the providers the backend has on (all three while payments are not configured, which then only says so): "Pay by
 * card" (Apple Pay and Google Pay come with Stripe Checkout), "PayPal" and "Crypto – BTC, ETH, USDT and 300+ coins";
 * one email field above them (the card and crypto checkouts use it; PayPal brings its own). A pay button asks the backend
 * for a hosted checkout and sends the buyer there; the checkout returns to the pricing page with ?claim=…&ref=….
 * The pricing page and the Unlock dialog both show it (`variant`). In the Unlock dialog – the studio, with the setup the
 * visitor just prepared – the checkout opens in a NEW TAB (opened within the click, so no popup blocker refuses it, and
 * pointed at the checkout once the backend answers) and the studio stays as it is: the claimed licence reaches it through
 * the storage event and the dialog says it is unlocked. When the browser refuses the tab, the checkout leaves in the studio's
 * own tab after remembering the studio's address, and the pricing page offers "Back to your setup" after the claim.
 * --- plate-redesign --- On the pricing page the plans are ruled columns, not cards: an ink rule, the plan's name ("Pro,
 * yearly", with the saving as words beside it: never a badge), the price in the narrow face, the plan's one sentence, then
 * the same pay buttons (only the yearly plan's card button is solid). `lead` is the page's own first column (Free: $0 and
 * the way into the studio), so the three stand on one grid. The email field comes under the columns there, beside the
 * small print: the card checkout's note, the coins the crypto checkout takes and the checkout line. The buttons read
 * "Pay by card", "PayPal" and "Crypto" in both places now, and the coins are that sentence (pay.cryptoCoins). The classes are
 * plan-col, plan-name, plan-price and plan-note (globals.css). The Unlock dialog shows the same two columns in small, on the
 * plate: the email field stays above them there, as the crypto checkout asks for it first. In both places the yearly plan's
 * card button is the one solid one, and none is while a licence is active: the claim notice's way into the studio leads then.
 * What a pay button did is said where it was pressed: under that plan's buttons, or under the email field when the email is
 * what is missing or wrong, with the focus on the field. (It was one line under the whole block, off a phone's screen, so a
 * refused button looked dead.) A busy button is aria-disabled, not disabled, so it keeps the focus.
 */

/** What a pay button did, and where it is said: under its plan's buttons, or under the email field. */
type Note = { at: Plan | "email"; tone: "muted" | "warn" | "danger"; text: string } | null;

export default function PlanCards({ variant = "page", lead }: { variant?: "page" | "dialog"; lead?: ReactNode }) {
  const t = useTranslations("Billing");
  const locale = useLocale();
  const billing = useBilling();
  const entitlement = useEntitlement();
  const emailId = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  // the licence's email is the natural default for a renewal or another period
  useEffect(() => {
    if (entitlement.email) setEmail((e) => e || entitlement.email || "");
  }, [entitlement.email]);
  useEffect(() => {
    if (note?.at === "email") focusField(emailId);
    // (under the buttons it may lie below the dialog's edge or the window's: it comes just into view, and nothing moves otherwise)
    else if (note && !busy) noteRef.current?.scrollIntoView({ block: "nearest" });
  }, [note, busy, emailId]);
  // Back from the provider's checkout: a browser may bring the page back as it was left, with every pay button still busy
  useEffect(() => {
    const restored = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setBusy(null);
      setNote(null);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  const plans = plansFromConfig(billing.config);
  const saving = yearlySavingPercent(plans);
  // --- legal-copy --- Until the backend has said which providers are on (the static page, a slow or failed /config), PayPal is not offered: it
  // is off on the live backend, and a pay button the page then takes back would be a promise the HTML made before payment.
  const shown: Provider[] = billing.config ? PROVIDERS.filter((p) => billing.config!.providers[p]) : billing.configState === "unconfigured" ? [...PROVIDERS] : PROVIDERS.filter((p) => p !== "paypal");
  const compact = variant === "dialog";
  // --- plate-redesign --- one solid button: with Pro on, buying again is no longer the thing to do (after a claim the notice above
  // the plans has the solid button)
  const leads = entitlement.status !== "pro";

  const pay = async (plan: Plan, provider: Provider) => {
    if (busy) return;
    if (!billing.client) {
      setNote({ at: plan, tone: "warn", text: t("pay.notConfigured") });
      return;
    }
    const mail = email.trim();
    if (provider === "crypto" && !isEmail(mail)) {
      setNote({ at: "email", tone: "danger", text: t("pay.emailNeeded") });
      return;
    }
    if (provider === "stripe" && mail && !isEmail(mail)) {
      setNote({ at: "email", tone: "danger", text: t("email.invalid") });
      return;
    }
    setBusy(`${plan}-${provider}`);
    setNote({ at: plan, tone: "muted", text: t("pay.redirecting") });
    const desktop = isDesktopApp();
    // the studio's tab stays where it is: the checkout gets a tab of its own, opened now – inside the click
    let tab: Window | null = null;
    if (compact && !desktop) {
      try {
        tab = window.open("", "_blank");
        if (tab) {
          tab.opener = null; // the provider's page gets no handle on the studio
          tab.document.title = t("pay.redirecting");
          if (tab.document.body) tab.document.body.textContent = t("pay.redirecting");
        }
      } catch {
        /* refused or not scriptable: the checkout leaves in this tab below */
      }
    }
    const r = await billing.client.checkout(provider, { plan, email: mail || undefined, locale, returnUrl: pricingReturnUrl(siteBaseUrl(), locale) });
    if (!r.ok) {
      tab?.close();
      setBusy(null);
      setNote({ at: plan, tone: "danger", text: t("pay.failed", { message: t(`refused.${refusalOf(r)}`) }) });
      return;
    }
    track("checkout_start", { plan, provider, from: compact ? "dialog" : "page" }); // --- analytics --- (the backend gave a checkout address; README "Analytics events")
    if (desktop) {
      // the app sends web pages to the system browser: the purchase is restored here afterwards with the receipt's reference
      window.open(r.value, "_blank");
      setBusy(null);
      setNote({ at: plan, tone: "muted", text: t("pay.desktop") });
      return;
    }
    if (tab) {
      setBusy(null);
      // closed by the visitor while the backend answered: the checkout was called off, the studio stays
      if (tab.closed) {
        setNote(null);
        return;
      }
      tab.location.href = r.value;
      setNote({ at: plan, tone: "muted", text: t("pay.newTab") });
      return;
    }
    // no tab of its own: leave from here, and remember the studio so the pricing page can lead back to the setup
    if (compact) rememberCheckoutFrom(sessionStore(), window.location);
    window.location.assign(r.value);
  };

  const label = (provider: Provider) => t(`pay.${provider}`);
  const emailError = note?.at === "email" ? note.text : null;
  const emailField = (
    <PageField
      label={t("email.label")}
      htmlFor={emailId}
      hint={
        <>
          {t("email.hint")}
          {shown.includes("paypal") && ` ${t("email.hintPaypal")}` /* --- legal-copy --- the PayPal sentence only when PayPal is offered */}
        </>
      }
      error={emailError}
      errorTestId="billing-pay-note"
    >
      <input
        id={emailId}
        type="email"
        autoComplete="email"
        inputMode="email"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (emailError) setNote(null);
        }}
        placeholder={t("email.placeholder")}
        className={pageInputClass}
        data-testid="billing-email"
        {...fieldError(emailId, emailError)}
      />
    </PageField>
  );
  const payButtons = (plan: Plan, yearly: boolean) => (
    <div className={cx("plan-pay", compact && "md:max-w-none")} role="group" aria-label={t("pay.label")}>
      {shown.map((provider) => (
        <button
          key={provider}
          type="button"
          data-pay={provider}
          disabled={billing.configState === "loading"}
          aria-disabled={busy !== null || undefined}
          onClick={() => void pay(plan, provider)}
          className={buttonClass({ variant: yearly && provider === "stripe" && leads ? "primary" : "secondary", size: compact ? "md" : "lg", block: true, wrap: true /* --- pay-buttons --- a long provider label wraps inside its button */ })}
        >
          {busy === `${plan}-${provider}` ? t("pay.redirecting") : label(provider)}
        </button>
      ))}
    </div>
  );
  // (the status element is there before its sentence, so a screen reader hears the sentence arrive)
  const payNote = (plan: Plan) => (
    <div role="status" className="relative">
      {note?.at === plan && (
        // (while the checkout opens the button itself says so to the eye)
        <p ref={noteRef} data-testid="billing-pay-note" className={busy ? "sr-only" : cx("mt-3 scroll-my-20 text-[0.9375rem] leading-[1.47]", note.tone === "danger" ? "text-danger" : note.tone === "warn" ? "text-warn" : "text-ink-2")}>
          {note.text}
        </p>
      )}
    </div>
  );
  // --- plate-redesign --- the two plans as ruled columns; on the pricing page the Free column (`lead`) comes first
  const columns = PLAN_IDS.map((plan) => {
    const yearly = plan === "yearly";
    return (
      <section key={plan} aria-labelledby={`${emailId}-${plan}`} data-testid={`plan-${plan}`} className={cx("plan-col", compact && "pb-0")}>
        <h3 id={`${emailId}-${plan}`} className="plan-name">
          {t(yearly ? "plan.proYearly" : "plan.proMonthly")}
          {yearly && saving > 0 && <span>{t("plan.save", { percent: saving })}</span>}
        </h3>
        <p className={cx("plan-price", compact && "text-[2.75rem]")}>
          <span data-testid={`price-${plan}`}>{formatUsd(plans[plan].usd, locale)}</span>
          <span>{t(yearly ? "plan.perYear" : "plan.perMonth")}</span>
        </p>
        <p className="plan-note">{yearly ? t("plan.yearlyNote", { price: formatUsd(plans.yearly.usd, locale) }) : t("plan.monthlyNote") /* --- legal-audit --- the yearly note names the amount billed, not a monthly equivalent */}</p>
        {payButtons(plan, yearly)}
        {payNote(plan)}
        {shown.length === 0 && <p className="type-small mt-3 text-warn">{t("pay.notConfigured")}</p> /* the backend has every provider off */}
        {shown.includes("crypto") && <p className="type-small mt-3 text-ink-3">{t("pay.cryptoNote", { days: plans[plan].prepaidDays })}</p>}
      </section>
    );
  });
  const smallPrint = (
    <>
      {(shown.includes("stripe") || shown.includes("crypto")) && (
        <p className="type-small text-ink-3">
          {shown.includes("stripe") && t("pay.stripeNote")}
          {shown.includes("stripe") && shown.includes("crypto") && " "}
          {shown.includes("crypto") && t("pay.cryptoCoins")}
        </p>
      )}
      <CheckoutLine compact={compact} />
    </>
  );
  // --- plate-redesign --- the pricing page: three ruled columns (the page's Free column first), then the email field beside the small print
  if (!compact) {
    return (
      <div data-testid="plan-cards" data-billing-config={billing.configState}>
        <div className="grid grid-cols-1 gap-x-6 md:grid-cols-3">
          {lead}
          {columns}
        </div>
        <div className="grid grid-cols-1 gap-x-6 gap-y-6 border-t border-line pt-5 md:grid-cols-3">
          {emailField}
          <div className="flex flex-col gap-2 md:col-span-2 md:pt-8">{smallPrint}</div>
        </div>
      </div>
    );
  }
  // --- plate-redesign --- the Unlock dialog: the email, the two columns, the small print
  return (
    <div data-testid="plan-cards" data-billing-config={billing.configState}>
      <div className="sm:max-w-[26rem]">{emailField}</div>
      <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-7 sm:grid-cols-2">{columns}</div>
      <div className="mt-6 flex flex-col gap-2">{smallPrint}</div>
    </div>
  );
}

/** --- legal-copy --- Under the pay buttons: the currency, the tax and the Terms (a plain link: the Unlock dialog is studio code, and it opens the Terms in a new tab so the setup stays). */
function CheckoutLine({ compact }: { compact: boolean }) {
  const t = useTranslations("Billing");
  const locale = useLocale();
  return (
    <p className="type-small text-ink-3" data-testid="billing-checkout-line">
      {t.rich("checkout.line", {
        terms: (chunks) => (
          <a href={assetPath(`/${locale}/terms/`)} className="text-link text-ink-2" {...(compact ? { target: "_blank", rel: "noopener" } : {})} data-testid="billing-checkout-terms">
            {chunks}
          </a>
        ),
      })}
    </p>
  );
}
