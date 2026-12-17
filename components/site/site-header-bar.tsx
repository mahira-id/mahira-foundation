import { Header } from "@/components/site/header";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { isAuthEnabled } from "@/lib/auth/env";
import { authPagePath } from "@/lib/auth/routes";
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
   * `switcher={{ href: "/en/…", unavailable: false }}`; the homepages pass
   * the other homepage (`/` ↔ `/en`).
   */
  switcher?: { href: string; unavailable: boolean };
  /** True on the account page itself: marks the "Akun" link as the current page. */
  accountCurrent?: boolean;
};

/**
 * The bar of the one site header (components/site/site-header.tsx) for a
 * known About link (`aboutHref`, null: no "Tentang" / "About" item). It
 * imports no CMS read, so the client error boundary
 * app/[locale]/publications/[slug]/error.tsx can render it too (with
 * `aboutHref={null}`, like the not-found and error pages before the header
 * refactor); a client import of site-header.tsx would bundle Payload into
 * the browser and break the build.
 *
 * Menu (lib/site/navigation.ts `primaryNav`, DECISIONS §2.27): Beranda /
 * Home always, Publikasi and Learning Hub while the CMS is on (their pages
 * answer 404 otherwise), Tentang / About when `aboutHref` is set.
 *
 * "Akun" / "Account" (M5-02, DECISIONS §2.18 decision 13): one neutral link
 * to `/{locale}/account`, only while accounts are on (lib/auth/env.ts); it
 * shows no login state. The language switcher sits to its left.
 */
export function SiteHeaderBar({ locale, current, switcher, accountCurrent = false, aboutHref }: SiteHeaderProps & { aboutHref: string | null }) {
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
