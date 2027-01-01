"use client";

import { useEffect, useId, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Button, { buttonClass } from "@/components/ui/Button";
import Field, { fieldError, focusField, pageInputClass } from "@/components/site/PageField";
import { IconArrowRight, IconClose, IconPlus } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { useAccount } from "@/lib/account/hooks";
import { isDesktopApp } from "@/lib/desktop/bridge";
import { ACCOUNT_PROFILE_ID, type AccountSnapshot } from "@/lib/account/controller";
import { accountViews, getPublishController, type AccountView, type PublishSnapshot } from "@/lib/publish/controller";
import { PUBLISH_PLATFORMS, type PublishPlatform } from "@/lib/publish/platforms";
import { assetPath } from "@/lib/site";

/*
 * --- user-accounts --- The Account page's panel (the site and the Windows app render the same page). Signed out: Create account
 * and Sign in on one form, plus the relay's address under Server. Signed in: who, Sign out, the connected channels – any
 * number of TikTok, Instagram and YouTube accounts, each added through the platform's own sign-in popup and kept on the
 * relay – then a pointer to the studio's Publish block, and Security (change the password, delete the account). The account's
 * state is lib/account/controller.ts; the channels are the Publish controller's relay accounts of the account's profile.
 * --- social-postiz --- The Windows app no longer connects channels here: a note (Account.postiz) sends it to Postiz,
 * where the channels are connected, and to the download page. The relay UI below stays for the browser studio.
 * --- plate-redesign --- A ruled list, no cards: every part is a section under an ink rule, its title in the side column and
 * its rows in the main one from 768 px on the page (stacked in the studio's dialog, which is narrow whatever the window is).
 * A platform is a row under a hairline. One solid button at most a state: Create account or Sign in when signed out, Open the
 * studio when signed in. Every other action is outlined or a text link. The two notes are ruled rows too: the Windows app's stands
 * on top in the app and in the studio's dialog, and after the form on a browser's page, which is about the browser studio.
 */

const PLATFORM_NAMES: Record<PublishPlatform, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" };

// --- plate-redesign --- a section's frame, its side column and its main one (`embedded`: the studio's dialog, always stacked)
// (`lead`: the dialog's first section, which stands under the dialog's own title bar and needs no rule of its own)
const sectionClass = (embedded: boolean, lead = false) => cx(lead ? "pb-10" : "border-t border-ink pb-10 pt-6", !embedded && "md:grid md:grid-cols-12 md:gap-x-6 md:pb-12");
const sideClass = (embedded: boolean) => cx("min-w-0", !embedded && "md:col-span-4 lg:col-span-3");
const mainClass = (embedded: boolean) => cx("min-w-0", !embedded && "md:col-span-8 md:mt-0 lg:col-span-9");
const h2Class = "type-h3 text-ink";
const sideText = "mt-2 text-[0.9375rem] leading-[1.47] text-ink-2";
const textLink = "text-link font-medium";
// --- plate-redesign --- (pages review) a link that stands by itself is 44 px tall on a touch screen
const touchLink = "[@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:items-center";
const fieldInput = pageInputClass;

/** One plain sentence about a state, in the state's colour. */
function Hint({ children, className, tone = "default" }: { children: ReactNode; className?: string; tone?: "default" | "warn" | "danger" | "ok" }) {
  const color = tone === "warn" ? "text-warn" : tone === "danger" ? "text-danger" : tone === "ok" ? "text-ok" : "text-ink-3";
  return <p className={cx("text-[0.9375rem] leading-[1.47]", color, className)}>{children}</p>;
}

type Translate = ReturnType<typeof useTranslations>;

/**
 * A link to another page of the site in the visitor's language. A plain anchor, not next-intl's Link: the studio's panel (which
 * shows this panel in a dialog) is imported by code that runs outside Next (tests/), where that Link cannot load. Inside the
 * studio's dialog it opens a new tab, so the clips waiting there are not lost.
 */
function SiteLink({ href, embedded, className, children }: { href: string; embedded: boolean; className?: string; children: ReactNode }) {
  const locale = useLocale();
  return (
    <a href={assetPath(`/${locale}${href}/`)} className={className} {...(embedded ? { target: "_blank", rel: "noopener" } : {})}>
      {children}
    </a>
  );
}

/** An error in the page's language (its code under `Account.errors`), --- own-words-first --- else our own plain sentence, then the server's text. */
function errorText(t: Translate, code: string | null, raw: string | null): string | null {
  return code && t.has(`errors.${code}`) ? t(`errors.${code}`) : raw ? `${t("errors.unknown")} ${raw}` : raw;
}

/** --- plate-redesign --- The message of a channel error: Publish hands its code on as "relay.network", the account's words for it are `errors.network`. */
export function channelErrorKey(t: Pick<Translate, "has">, code: string | null): string {
  const key = `errors.${code?.replace(/^relay\./, "")}`;
  return code && t.has(key) ? key : "errors.unknown";
}

/** An error that belongs to no field, by the button it answers. One that belongs to a field stands under it (Field's `error`). */
function FormError({ error, code }: { error: string; code: string | null }) {
  return (
    <p role="alert" className="text-[0.9375rem] leading-[1.47] text-danger" data-testid="account-error" data-code={code ?? ""}>
      {error}
    </p>
  );
}
const PASSWORD_ERRORS = ["weakPassword", "weak_password", "bad_password"];
/** The field of the sign-in form an error is about. */
const formField = (code: string | null): "email" | "password" | null => (code === null ? null : ["badEmail", "bad_email", "email_taken"].includes(code) ? "email" : PASSWORD_ERRORS.includes(code) ? "password" : null);

function Avatar({ src, name }: { src: string | null; name: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" referrerPolicy="no-referrer" className="h-8 w-8 shrink-0 bg-surface-3 object-cover" />;
  }
  return (
    <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center bg-surface-3 text-sm font-medium text-ink">
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/* ------------------------------------------------------------------ signed out */

function ServerSettings({ a, t }: { a: AccountSnapshot; t: Translate }) {
  const { controller } = useAccount();
  const id = useId();
  const [value, setValue] = useState("");
  const missing = a.ready && !a.relayUrl;
  // The block opens by itself while there is no server to talk to, and then stays as the visitor leaves it: saving the address
  // must not close it on the "Connected to …" line that answers the save.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (missing) setOpen(true);
  }, [missing]);
  let host = "";
  try {
    host = a.relayUrl ? new URL(a.relayUrl).host : "";
  } catch {
    host = a.relayUrl;
  }
  const error = a.errorCode === "badUrl" ? errorText(t, a.errorCode, a.error) : null;
  return (
    <details className="mt-8 border-y border-line text-[0.9375rem]" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} data-testid="account-server">
      <summary className="flex min-h-11 cursor-pointer select-none items-center font-medium text-ink hover:underline hover:decoration-2 hover:underline-offset-4">{t("server.summary")}</summary>
      <div className="space-y-4 pb-5 pt-1">
        <p className="leading-[1.47] text-ink-2">{missing ? t("server.none") : t("server.intro")}</p>
        {a.healthStatus === "loading" && <Hint>{t("server.checking")}</Hint>}
        {a.healthStatus === "ok" && host && <Hint tone="ok">{t("server.ready", { host })}</Hint>}
        {a.healthStatus === "error" && <Hint tone="danger">{t("server.unreachable")}</Hint>}
        <Field label={t("server.label")} htmlFor={id} error={error} errorTestId="account-error" errorCode="badUrl">
          <input
            id={id}
            type="url"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) controller.dismiss();
            }}
            placeholder={a.relayUrl || t("server.placeholder")}
            className={fieldInput}
            autoComplete="off"
            spellCheck={false}
            {...fieldError(id, error)}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              if (!controller.setRelayUrl(value)) focusField(id);
            }}
            disabled={!value.trim()}
          >
            {t("server.save")}
          </Button>
          {a.envRelayUrl && (
            <Button
              variant="ghost"
              onClick={() => {
                setValue("");
                controller.setRelayUrl("");
              }}
            >
              {t("server.reset")}
            </Button>
          )}
        </div>
      </div>
    </details>
  );
}

function SignedOut({ a, t, embedded }: { a: AccountSnapshot; t: Translate; embedded: boolean }) {
  const { controller } = useAccount();
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const ids = { name: useId(), email: useId(), password: useId(), panel: useId() };
  const closed = mode === "signup" && a.health?.signup === false;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (a.busy) return;
    void (mode === "signup" ? controller.signup(form.email, form.password, form.name) : controller.login(form.email, form.password)).then((ok) => {
      if (ok) return setForm({ name: "", email: "", password: "" });
      const field = formField(controller.getSnapshot().errorCode);
      if (field) focusField(ids[field]);
    });
  };
  const wrongField = formField(a.errorCode);
  // (a wrong server address is said under its own field, in the Server block)
  const error = a.errorCode === "badUrl" ? null : errorText(t, a.errorCode, a.error);
  const wrong = (field: "email" | "password") => (wrongField === field ? error : null);
  const edit = (field: "name" | "email" | "password", value: string) => {
    setForm({ ...form, [field]: value });
    if (wrongField === field) controller.dismiss();
  };
  const tabId = (m: string) => `${ids.panel}-${m}`;
  const show = (m: "signup" | "login") => {
    if (m === mode) return;
    setMode(m);
    controller.dismiss();
  };
  // the arrow keys, Home and End move between the two words, as in every tab list; the Tab key stops at the open one
  const onTabKey = (e: KeyboardEvent) => {
    const to = e.key === "Home" ? "signup" : e.key === "End" ? "login" : /^Arrow(Left|Right|Up|Down)$/.test(e.key) ? (mode === "signup" ? "login" : "signup") : null;
    if (!to) return;
    e.preventDefault();
    show(to);
    document.getElementById(tabId(to))?.focus();
  };
  return (
    <section className={sectionClass(embedded)} aria-labelledby="account-form-title" data-testid="account-signed-out">
      <h2 id="account-form-title" className="sr-only">
        {t("tabs.label")}
      </h2>
      {/* --- plate-redesign --- the two forms as two words: the open one in the ink with the ink rule under it. In a row on one
          hairline over the form, and in the side column from 768 px on the page */}
      <div role="tablist" aria-label={t("tabs.label")} className={cx(sideClass(embedded), "flex gap-7 border-b border-line", !embedded && "md:flex-col md:items-start md:gap-1 md:border-b-0")}>
        {(["signup", "login"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            id={tabId(m)}
            aria-selected={mode === m}
            aria-controls={ids.panel}
            tabIndex={mode === m ? 0 : -1}
            onClick={() => show(m)}
            onKeyDown={onTabKey}
            className={cx("type-h3 -mb-px inline-flex min-h-11 cursor-pointer items-center border-b-2 transition-colors duration-150", !embedded && "md:min-h-9", mode === m ? "border-ink text-ink" : "border-transparent text-ink-3 hover:text-ink")}
            data-testid={`account-tab-${m}`}
          >
            {m === "signup" ? t("tabs.signUp") : t("tabs.signIn")}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={ids.panel} aria-labelledby={tabId(mode)} className={cx(mainClass(embedded), "mt-7 max-w-[460px]")}>
      {a.notice && a.notice !== "passwordChanged" && (
        <p role="status" className="mb-5 text-[0.9375rem] leading-[1.47] text-ink" data-testid="account-notice">
          {t(`notice.${a.notice}`)}
        </p>
      )}
      <form onSubmit={submit} className="space-y-5" noValidate>
        {mode === "signup" && (
          <Field label={t("form.name")} htmlFor={ids.name} hint={t("form.nameHint")}>
            <input id={ids.name} type="text" value={form.name} onChange={(e) => edit("name", e.target.value)} className={fieldInput} autoComplete="name" maxLength={60} />
          </Field>
        )}
        <Field label={t("form.email")} htmlFor={ids.email} error={wrong("email")} errorTestId="account-error" errorCode={a.errorCode ?? ""}>
          <input id={ids.email} type="email" value={form.email} onChange={(e) => edit("email", e.target.value)} className={fieldInput} autoComplete="email" inputMode="email" required {...fieldError(ids.email, wrong("email"))} />
        </Field>
        <Field label={t("form.password")} htmlFor={ids.password} hint={mode === "signup" ? t("form.passwordHint") : undefined} error={wrong("password")} errorTestId="account-error" errorCode={a.errorCode ?? ""}>
          <input id={ids.password} type="password" value={form.password} onChange={(e) => edit("password", e.target.value)} className={fieldInput} autoComplete={mode === "signup" ? "new-password" : "current-password"} required {...fieldError(ids.password, wrong("password"))} />
        </Field>
        {closed && <Hint tone="warn">{t("server.closed")}</Hint>}
        {error && !wrongField && <FormError error={error} code={a.errorCode} />}
        <Button type="submit" variant="primary" size="xl" block disabled={!a.relayUrl || closed} aria-disabled={a.busy || undefined} data-testid="account-submit">
          {a.busy ? t("form.working") : mode === "signup" ? t("form.createAccount") : t("form.signIn")}
        </Button>
        {!a.relayUrl && <Hint>{t("form.noServer")}</Hint>}
        {mode === "signup" && (
          <p className="type-small text-ink-3">
            {t.rich("form.agree", {
              terms: (chunks) => (
                <SiteLink href="/terms" embedded={embedded} className="text-link">
                  {chunks}
                </SiteLink>
              ),
              privacy: (chunks) => (
                <SiteLink href="/privacy" embedded={embedded} className="text-link">
                  {chunks}
                </SiteLink>
              ),
            })}
          </p>
        )}
      </form>
      <ServerSettings a={a} t={t} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ signed in */

function ChannelRow({ view, s, t }: { view: AccountView; s: PublishSnapshot; t: Translate }) {
  const c = getPublishController();
  const label = view.handle ? `${view.name} · ${view.handle}` : view.name;
  return (
    <li className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 border-b border-line py-2.5" data-account-channel={view.id} data-platform={view.platform}>
      <Avatar src={view.avatar} name={view.name} />
      {/* --- plate-redesign --- (pages review) the name gives way sooner (5 rem, not 9): on a phone a long "Reconnect" (pl, es)
          and the remove button stay on the name's line */}
      <span className="min-w-[5rem] flex-1 truncate text-base text-ink" title={view.note ?? label}>
        {label}
      </span>
      {view.expired && (
        <Button size="sm" onClick={() => c.connectRelay(view.platform)} className="border-warn text-warn">
          {t("connections.reconnect")}
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => void c.removeRelayAccount(view.id)}
        disabled={s.sending}
        className="w-8 px-0 [@media(pointer:coarse)]:w-11"
        aria-label={t("connections.disconnect", { name: label })}
        title={t("connections.disconnect", { name: label })}
      >
        <IconClose size={14} />
      </Button>
    </li>
  );
}

function Channels({ t, embedded }: { t: Translate; embedded: boolean }) {
  const c = getPublishController();
  const s = useSyncExternalStore(c.subscribe, c.getSnapshot, c.getServerSnapshot);
  // The channels shown are the account's: make its relay profile the one in use (Publish may have another selected).
  const hasProfile = s.stored.relayProfiles.some((p) => p.id === ACCOUNT_PROFILE_ID);
  const active = s.relay.profileId === ACCOUNT_PROFILE_ID;
  useEffect(() => {
    if (hasProfile && !active) c.selectProfile(ACCOUNT_PROFILE_ID);
  }, [c, hasProfile, active]);
  const views = active ? accountViews(s, Date.now()).filter((v) => v.via === "relay") : [];
  const apps = s.relay.info?.platforms;
  return (
    <section className={sectionClass(embedded)} aria-labelledby="account-channels" data-testid="account-channels">
      <div className={sideClass(embedded)}>
        <h2 id="account-channels" className={h2Class}>
          {t("connections.title")}
        </h2>
        <p className={sideText}>{t("connections.intro")}</p>
        <button type="button" onClick={() => void c.refreshRelay()} className={cx(textLink, "mt-3 inline-flex min-h-9 cursor-pointer items-center text-[0.9375rem] [@media(pointer:coarse)]:min-h-11")}>
          {t("connections.reload")}
        </button>
      </div>
      <div className={cx(mainClass(embedded), "mt-5")}>
        {s.relay.status === "loading" && <p className="mb-4 text-[0.9375rem] text-ink-3">{t("connections.loading")}</p>}
        {s.relay.error && (
          <p role="alert" className="mb-4 text-[0.9375rem] leading-[1.47] text-danger" data-testid="account-channels-error">
            {/* (a list that did load has the error of a sign-in or a disconnect here: it stands alone) */}
            {s.relay.status === "error" ? t("connections.relayError", { error: t(channelErrorKey(t, s.relay.errorCode)) }) : t(channelErrorKey(t, s.relay.errorCode))}
          </p>
        )}
        <div className="border-b border-line">
          {PUBLISH_PLATFORMS.map((platform) => {
            const list = views.filter((v) => v.platform === platform);
            const missing = apps && !apps[platform];
            const name = PLATFORM_NAMES[platform];
            return (
              <div key={platform} className={cx("grid gap-x-6 gap-y-3 border-t border-line py-4 first:border-t-0 first:pt-0", !embedded && "sm:grid-cols-[9.5rem_minmax(0,1fr)]")} data-account-platform={platform}>
                <div className={cx("flex items-baseline justify-between gap-3", !embedded && "sm:block")}>
                  <h3 className="text-base font-semibold text-ink">{name}</h3>
                  <span className={cx("num text-[0.9375rem] text-ink-3", !embedded && "sm:mt-0.5 sm:block")}>{t("connections.count", { count: list.length })}</span>
                </div>
                <div className="min-w-0">
                  {list.length > 0 && (
                    <ul className="mb-3 border-t border-line">
                      {list.map((v) => (
                        <ChannelRow key={v.key} view={v} s={s} t={t} />
                      ))}
                    </ul>
                  )}
                  <Button
                    icon={<IconPlus size={14} />}
                    onClick={() => c.connectRelay(platform)}
                    disabled={!!missing || !!s.connecting || s.relay.status === "error" || !active}
                    data-account-connect={platform}
                  >
                    {list.length ? t("connections.another", { platform: name }) : t("connections.connect", { platform: name })}
                  </Button>
                  {missing && <Hint className="mt-2">{t("connections.notSetUp", { platform: name })}</Hint>}
                </div>
              </div>
            );
          })}
        </div>
        {s.connecting && (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[0.9375rem] text-ink-2" role="status">
            <span>{t("connections.waiting", { platform: PLATFORM_NAMES[s.connecting] })}</span>
            <Button size="sm" variant="ghost" onClick={() => c.cancelConnect()}>
              {t("connections.cancel")}
            </Button>
          </div>
        )}
        {s.connectLink && (
          <p className="mt-4 text-[0.9375rem] leading-[1.47] text-warn">
            {t("connections.popupBlocked")}{" "}
            <a href={s.connectLink} target="_blank" rel="noopener" className={textLink}>
              {t("connections.openSignIn")}
            </a>
          </p>
        )}
      </div>
    </section>
  );
}

function Security({ a, t, embedded }: { a: AccountSnapshot; t: Translate; embedded: boolean }) {
  const { controller } = useAccount();
  const ids = { current: useId(), next: useId(), del: useId() };
  const [pw, setPw] = useState({ current: "", next: "" });
  const [del, setDel] = useState("");
  // which of the two forms was sent last: its error stands in it, under the password it is about or else over its button
  const [sent, setSent] = useState<"password" | "delete" | null>(null);
  // (signed in, only the password can be wrong: the sign-in form's "email or password" names a field that is not here)
  const error = errorText(t, sent && a.errorCode === "bad_credentials" ? "wrong_password" : a.errorCode, a.error);
  const wrong = !sent || !a.errorCode ? null : a.errorCode === "bad_credentials" ? (sent === "delete" ? "del" : "current") : sent === "password" && PASSWORD_ERRORS.includes(a.errorCode) ? "next" : null;
  const errorOf = (field: "current" | "next" | "del") => (wrong === field ? error : null);
  const fieldProps = (field: "current" | "next" | "del") => ({ error: errorOf(field), errorTestId: "account-error", errorCode: a.errorCode ?? "" });
  const send = (form: "password" | "delete", request: () => Promise<boolean>) => {
    if (a.busy) return;
    setSent(form);
    void request().then((ok) => {
      if (ok) return setPw({ current: "", next: "" });
      const code = controller.getSnapshot().errorCode;
      if (code === "bad_credentials") focusField(form === "delete" ? ids.del : ids.current);
      else if (form === "password" && code && PASSWORD_ERRORS.includes(code)) focusField(ids.next);
    });
  };
  return (
    <section className={sectionClass(embedded)} aria-labelledby="account-security">
      <div className={sideClass(embedded)}>
        <h2 id="account-security" className={h2Class}>
          {t("security.title")}
        </h2>
      </div>
      <div className={cx(mainClass(embedded), "mt-5")}>
      {a.notice === "passwordChanged" && (
        <p role="status" className="mb-5 text-[0.9375rem] leading-[1.47] text-ok" data-testid="account-notice">
          {t("notice.passwordChanged")}
        </p>
      )}
      {error && !sent && (
        <div className="mb-5">
          <FormError error={error} code={a.errorCode} />
        </div>
      )}
      <div className={cx("grid gap-x-6 gap-y-10", !embedded && "lg:grid-cols-2")}>
        <form
          className="max-w-[360px] space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            send("password", () => controller.changePassword(pw.current, pw.next));
          }}
        >
          <Field label={t("security.currentPassword")} htmlFor={ids.current} {...fieldProps("current")}>
            <input id={ids.current} type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className={fieldInput} autoComplete="current-password" required {...fieldError(ids.current, errorOf("current"))} />
          </Field>
          <Field label={t("security.newPassword")} htmlFor={ids.next} hint={t("form.passwordHint")} {...fieldProps("next")}>
            <input id={ids.next} type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={fieldInput} autoComplete="new-password" required {...fieldError(ids.next, errorOf("next"))} />
          </Field>
          {error && sent === "password" && !wrong && <FormError error={error} code={a.errorCode} />}
          <Button type="submit" size="lg" disabled={!pw.current || !pw.next} aria-disabled={a.busy || undefined}>
            {t("security.changePassword")}
          </Button>
        </form>
        <form
          className="max-w-[360px] space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            send("delete", () => controller.deleteAccount(del));
          }}
        >
          <h3 className="text-base font-semibold text-ink">{t("security.deleteTitle")}</h3>
          <Hint tone="warn">{t("security.deleteWarning")}</Hint>
          <Field label={t("security.deletePassword")} htmlFor={ids.del} {...fieldProps("del")}>
            <input id={ids.del} type="password" value={del} onChange={(e) => setDel(e.target.value)} className={fieldInput} autoComplete="current-password" required {...fieldError(ids.del, errorOf("del"))} />
          </Field>
          {error && sent === "delete" && !wrong && <FormError error={error} code={a.errorCode} />}
          <Button type="submit" variant="danger" size="lg" disabled={!del} aria-disabled={a.busy || undefined} data-testid="account-delete">
            {t("security.delete")}
          </Button>
        </form>
      </div>
      </div>
    </section>
  );
}

function SignedIn({ a, t, embedded }: { a: AccountSnapshot; t: Translate; embedded: boolean }) {
  const { controller } = useAccount();
  const session = a.session!;
  return (
    <div data-testid="account-signed-in">
      <section className={sectionClass(embedded)}>
        <div className={sideClass(embedded)}>
          <p className={cx(h2Class, "break-words")} data-testid="account-name">
            {t("signedIn.title", { name: session.user.name })}
          </p>
          <p className="mt-1 break-all text-[0.9375rem] text-ink-2" data-testid="account-email">
            {session.user.email}
          </p>
        </div>
        <div className={cx(mainClass(embedded), "mt-4 flex flex-col items-start gap-4")}>
          <p className="max-w-[60ch] text-base leading-[1.5] text-ink-2">{t("signedIn.note")}</p>
          <Button size="lg" onClick={() => void controller.logout()} disabled={a.busy} data-testid="account-signout">
            {t("signedIn.signOut")}
          </Button>
        </div>
      </section>
      <Channels t={t} embedded={embedded} />
      {!embedded && (
        <section className={sectionClass(false)} aria-labelledby="account-next">
          <div className={sideClass(false)}>
            <h2 id="account-next" className={h2Class}>
              {t("next.title")}
            </h2>
          </div>
          <div className={cx(mainClass(false), "mt-4 flex flex-col items-start gap-5")}>
            <p className="max-w-[60ch] text-base leading-[1.5] text-ink-2">{t("next.text")}</p>
            <SiteLink href="/simulator" embedded={false} className={buttonClass({ variant: "primary", size: "xl" })}>
              {t("next.studio")}
              <IconArrowRight size={16} />
            </SiteLink>
          </div>
        </section>
      )}
      <Security a={a} t={t} embedded={embedded} />
    </div>
  );
}

/** --- social-postiz --- the Windows app connects channels in Postiz and posts from its Accounts and Posts tabs, not here */
function WindowsAppNote({ t, embedded, lead = false }: { t: Translate; embedded: boolean; lead?: boolean }) {
  return (
    <div className={sectionClass(embedded, lead && embedded)} data-testid="account-postiz">
      <p className={cx(sideClass(embedded), h2Class)}>{t("postiz.title")}</p>
      <div className={cx(mainClass(embedded), "mt-2 max-w-[60ch]")}>
        <p className="text-base leading-[1.5] text-ink-2">{t("postiz.text")}</p>
        <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-base">
          <a href="https://postiz.com" target="_blank" rel="noopener noreferrer" className={cx(textLink, touchLink)}>
            {t("postiz.link")}
          </a>
          <SiteLink href="/download" embedded={embedded} className={cx(textLink, touchLink)}>
            {t("postiz.download")}
          </SiteLink>
        </p>
      </div>
    </div>
  );
}

/** `embedded`: inside the studio's Account dialog, where "Open the studio" would point at the page it is on. */
export default function AccountPanel({ embedded = false }: { embedded?: boolean }) {
  const t = useTranslations("Account");
  const { snapshot: a } = useAccount();
  if (!a.ready) return <div className="min-h-[240px]" aria-busy="true" data-testid="account-loading" />;
  // --- legal-copy --- the relay's own answer decides: when its health lists no platform, no channel can be connected, and the page says so
  const noPlatform = a.healthStatus === "ok" && !!a.health && !a.health.platforms.tiktok && !a.health.platforms.instagram && !a.health.platforms.youtube;
  const appFirst = embedded || isDesktopApp();
  return (
    <>
      {appFirst && <WindowsAppNote t={t} embedded={embedded} lead />}
      {noPlatform && (
        <div role="status" className={sectionClass(embedded)} data-testid="account-channels-closed">
          <p className={cx(sideClass(embedded), h2Class, "text-warn")}>{t("closed.title")}</p>
          <p className={cx(mainClass(embedded), "mt-2 max-w-[60ch] text-base leading-[1.5] text-ink-2")}>{t("closed.text")}</p>
        </div>
      )}
      {a.session ? <SignedIn a={a} t={t} embedded={embedded} /> : <SignedOut a={a} t={t} embedded={embedded} />}
      {!appFirst && <WindowsAppNote t={t} embedded={embedded} />}
    </>
  );
}
