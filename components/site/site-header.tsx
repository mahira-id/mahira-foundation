import { connection } from "next/server";
import { Suspense } from "react";
import { Header } from "@/components/site/header";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { isAuthEnabled } from "@/lib/auth/env";
import { authPagePath } from "@/lib/auth/routes";
import { getAboutHref } from "@/lib/cms/public-content";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { languageSwitchHref, otherLocale, type Locale } from "@/lib/i18n/locales";
import { primaryNav, type NavKey } from "@/lib/site/navigation";
import { isCmsEnabled } from "@/payload/env";

export type SiteHeaderProps = {
  locale: Locale;
  /** The menu item of the page itself (`aria-current="page"`): "home" on the homepage. */
  current?: NavKey;
  /**
   * Switcher target of the page (DEC-005, M3-05, DECISIONS §2.11 P8 A): the
   * counterpart, or the other index with `unavailable: true`, which adds the
   * "not available in the other language" note. Default: the other locale's
   * publication index. A page passes it as
   * `switcher={{ href: "/en/…", unavailable: false }}`.
   */
  switcher?: { href: string; unavailable: boolean };
  /** True on the account page itself: marks the "Akun" link as the current page. */
  accountCurrent?: boolean;
};

/**
 * The one site header of `/` and every `/{locale}/…` page (Owner 2026-12-17
 * requests 3 and 4; it replaced the separate homepage and locale headers). The
 * markup and the mobile menu are in components/site/header.tsx; this server
 * component prepares what it shows.
 *
 * Menu (lib/site/navigation.ts `primaryNav`, DECISIONS §2.27): Beranda /
 * Home always, Publikasi and Learning Hub while the CMS is on (their pages
 * answer 404 otherwise), Tentang / About only while the About page of the
 * locale is visible. That About read is request-time inside Suspense, so
 * the page shell stays static and a publish shows without a deploy; the
 * fallback is the same bar without "Tentang". `getAboutHref` never throws.
 *
 * "Akun" / "Account" (M5-02, DECISIONS §2.18 decision 13): one neutral link
 * to `/{locale}/account`, only while accounts are on (lib/auth/env.ts); it
 * shows no login state. The language switcher sits to its left.
 */
function SiteHeaderBar({ locale, current, switcher, accountCurrent = false, aboutHref }: SiteHeaderProps & { aboutHref: string | null }) {
  const dictionary = getDictionary(locale);
  const items = primaryNav(locale, { cms: isCmsEnabled(), aboutHref, withHome: true });
  return (
    <Header
      account={
        isAuthEnabled()
          ? { href: authPagePath(locale, "account"), label: dictionary.account.navLabel, current: accountCurrent }
          : undefined
      }
      current={current}
      items={items}
      labels={{
        homeLink: dictionary.homeLinkLabel,
        nav: dictionary.nav.label,
        mobileNav: dictionary.menu.navLabel,
        menu: dictionary.menu.open,
        close: dictionary.menu.close,
        openLabel: dictionary.menu.openLabel,
        closeLabel: dictionary.menu.closeLabel,
      }}
      locale={locale}
      switcher={
        <LanguageSwitcher
          locale={locale}
          otherHref={switcher?.href ?? languageSwitchHref(otherLocale(locale))}
          otherTitle={switcher?.unavailable ? dictionary.detail.unavailable : undefined}
        />
      }
    />
  );
}

async function SiteHeaderWithAbout(props: SiteHeaderProps) {
  await connection();
  return <SiteHeaderBar {...props} aboutHref={await getAboutHref(props.locale)} />;
}

export function SiteHeader(props: SiteHeaderProps) {
  const fallback = <SiteHeaderBar {...props} aboutHref={null} />;
  if (!isCmsEnabled()) return fallback;
  return (
    <Suspense fallback={fallback}>
      <SiteHeaderWithAbout {...props} />
    </Suspense>
  );
}
