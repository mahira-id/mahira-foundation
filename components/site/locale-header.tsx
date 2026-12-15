import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/mahira";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { isAuthEnabled } from "@/lib/auth/env";
import { authPagePath } from "@/lib/auth/routes";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { languageSwitchHref, otherLocale, type Locale } from "@/lib/i18n/locales";
import { primaryNav } from "@/lib/site/navigation";
import { isCmsEnabled } from "@/payload/env";

type LocaleHeaderProps = {
  locale: Locale;
  /**
   * Switcher target of a detail page (M3-05, DECISIONS §2.11 P8 A): the
   * counterpart, or the other index with `unavailable: true`. Default: the
   * other locale's publication index.
   */
  switcher?: { href: string; unavailable: boolean };
  /**
   * The "Tentang" / "About" link (M3-09, DECISIONS §2.15 decision 5), put
   * after the Learning Hub link: `<AboutNavLink locale={…} />`, which
   * renders nothing unless that locale's About page is visible. Pages with
   * no CMS read (not-found, error boundary) pass none.
   */
  aboutLink?: ReactNode;
  /** The menu item of the page itself (`aria-current="page"`). */
  current?: "publications" | "learning-hub";
  /** True on the account page itself: marks the "Akun" link as the current page. */
  accountCurrent?: boolean;
};

const linkClass = "pb-0.5 text-[0.8125rem] font-semibold text-white underline-offset-4 hover:underline";

/**
 * Header bar of the locale-prefixed pages; same styling as the homepage
 * header. The logo goes to `/`, which is Indonesian, so English pages mark
 * it with `hrefLang="id"` (P8 A).
 *
 * M8-01 (DECISIONS §2.27 requests 6, 8): while the CMS is on, the
 * "Publikasi" and "Learning Hub" links are always there (also while they
 * have no content; their pages then show an empty state), built from
 * lib/site/navigation.ts. With the CMS off those pages answer 404, so the
 * links are not rendered. The links sit in one `nav` that takes the free
 * space (`ml-auto`), before the "Akun" link.
 *
 * M5-02 (DECISIONS §2.18 decision 13): one neutral "Akun" / "Account" link
 * to `/{locale}/account`, after the other links, only while accounts are on
 * (lib/auth/env.ts). It shows no login state. A plain `<a>`: the client
 * router must not store a redirect of the account gate (plan D2, §2.10).
 */
export function LocaleHeader({ locale, switcher, aboutLink, current, accountCurrent = false }: LocaleHeaderProps) {
  const dictionary = getDictionary(locale);
  const cms = isCmsEnabled();
  const accountOn = isAuthEnabled();
  const items = primaryNav(locale, { cms, aboutHref: null }).filter((item) => item.key === "publications" || item.key === "learning-hub");
  return (
    <header className="on-dark sticky top-0 z-50 border-b border-white/15 bg-brand-500 text-white">
      {/* M4-01 (WCAG 1.4.10): `flex-wrap` and `min-h-20` instead of `h-20`, so at 320 px the language switcher wraps to a second row instead of leaving the viewport. At widths where everything fits, the bar is the same 5rem high one row. */}
      <div className="container-editorial flex min-h-20 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
        <Link
          aria-label={dictionary.homeLinkLabel}
          className="shrink-0"
          href="/"
          hrefLang={locale === "id" ? undefined : "id"}
        >
          <Logo className="h-7 w-auto sm:h-8" priority tone="emblem" />
        </Link>
        {cms || accountOn ? (
          <nav aria-label={dictionary.nav.label} className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2">
            {items.map((item) => {
              const isCurrent = item.key === current;
              return (
                <Link
                  aria-current={isCurrent ? "page" : undefined}
                  className={`${linkClass}${isCurrent ? " border-b border-orange" : ""}`}
                  data-header-learning-hub={item.key === "learning-hub" ? "" : undefined}
                  data-header-publications={item.key === "publications" ? "" : undefined}
                  href={item.href}
                  key={item.key}
                >
                  {item.label}
                </Link>
              );
            })}
            {aboutLink}
            {/* Matches by href elsewhere: its class list must not name `data-header-about` (ABUI1 counts that token). */}
            {accountOn ? (
              <a
                aria-current={accountCurrent ? "page" : undefined}
                className={`${linkClass}${accountCurrent ? " border-b border-orange" : ""}`}
                data-header-account
                href={authPagePath(locale, "account")}
              >
                {dictionary.account.navLabel}
              </a>
            ) : null}
          </nav>
        ) : null}
        <LanguageSwitcher
          locale={locale}
          otherHref={switcher?.href ?? languageSwitchHref(otherLocale(locale))}
          otherTitle={switcher?.unavailable ? dictionary.detail.unavailable : undefined}
        />
      </div>
    </header>
  );
}
