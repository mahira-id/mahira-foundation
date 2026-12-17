import { Logo } from "@/components/brand/mahira";
import { ArrowIcon } from "@/components/ui/icons";
import { SocialIcon } from "@/components/ui/social-icons";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { homePath, LOCALES, type Locale } from "@/lib/i18n/locales";
import { getPrivacyContent, privacyPath } from "@/lib/privacy/privacy-content";
import type { NavItem } from "@/lib/site/navigation";
import { SOCIAL_LINKS } from "@/lib/site/social-links";
/** Each language in its own name, as the note showed them before ("Indonesia / English"). */
const FOOTER_LANGUAGE_NAMES: Record<Locale, string> = { id: "Indonesia", en: "English" };
/**
 * Site footer. `items` (M8-01, DECISIONS §2.27 requests 5, 8): the "Jelajahi"
 * list from lib/site/navigation.ts `footerNav`; every item opens a page.
 * Acara and Bergabung join this list with their pages (M8-02, M8-03), not the
 * header.
 *
 * The texts come from the dictionary of `locale` and the list links stay in
 * that locale (§2.27, Owner answer 2 of 2026-12-16); the logo and the
 * Beranda / Home item open the homepage of the locale (`/` or `/en`).
 *
 * `home` is a homepage (`/` or `/en`, Owner 2026-12-17 request 5): its logo
 * and "back to top" links stay on the page, and the language note links the
 * other homepage (the "English segera" marker is gone now that `/en`
 * exists). Without it the footer is the one of the `/{locale}/…` pages,
 * whose language switch stays in the header (it knows the counterpart page,
 * DEC-005).
 */
export function Footer({ items, locale = "id", home = false }: { items: NavItem[]; locale?: Locale; home?: boolean }) {
  const dictionary = getDictionary(locale);
  const { footer } = dictionary;
  const topHref = home ? "#beranda" : "#";
  const logoLinkProps = home ? { href: "#beranda" } : { href: homePath(locale) };
  return (
    <footer className="on-dark mt-auto border-t-2 border-orange bg-ink text-silver" data-site-footer={locale}>
      <div className="container-editorial py-14 md:py-16">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <a
              aria-label={home ? undefined : dictionary.homeLinkLabel}
              className="inline-block"
              {...logoLinkProps}
            >
              <Logo className="h-8 w-auto" tone="silver" />
            </a>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-silver">{footer.about}</p>
            <ul aria-label={footer.social} className="mt-6 flex items-center gap-2" data-footer-social>
              {SOCIAL_LINKS.map((link) => (
                <li key={link.key}>
                  <a
                    aria-label={link.label}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-silver transition-colors hover:bg-white/10 hover:text-white"
                    data-footer-social-link={link.key}
                    href={link.href}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <SocialIcon className="h-5 w-5" name={link.key} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-2 lg:col-span-7">
            <nav aria-label={footer.explore}>
              <h2 className="eyebrow text-silver">{footer.explore}</h2>
              <ul className="mt-4 space-y-3">
                {items.map((item) => (
                  <li key={item.key}>
                    <a
                      className="text-sm text-silver transition-colors hover:text-white"
                      data-nav-item={item.key}
                      href={item.href}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            {home ? (
              <div className="col-span-2 sm:col-span-1" data-footer-language>
                <h2 className="eyebrow text-silver">{footer.language}</h2>
                <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                  {LOCALES.flatMap((code, index) => [
                    index > 0 ? (
                      <span aria-hidden="true" className="text-white/35" key={`sep-${code}`}>
                        /
                      </span>
                    ) : null,
                    code === locale ? (
                      <span aria-current="true" className="text-white" key={code} lang={code}>
                        {FOOTER_LANGUAGE_NAMES[code]}
                      </span>
                    ) : (
                      <a
                        className="text-silver underline-offset-4 transition-colors hover:text-white hover:underline"
                        href={homePath(code)}
                        hrefLang={code}
                        key={code}
                        lang={code}
                      >
                        {FOOTER_LANGUAGE_NAMES[code]}
                      </a>
                    ),
                  ])}
                </p>
              </div>
            ) : null}
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-4 border-t border-white/15 pt-6 text-xs text-silver sm:flex-row sm:items-center sm:justify-between">
          <p>{footer.copyright}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <p>{footer.motto}</p>
            {/* Owner answer 1 (M4 PR-1): the privacy page is linked from the footer; "Kebijakan privasi" / "Privacy policy" since DECISIONS §2.29. */}
            <a
              className="font-semibold text-white underline underline-offset-4 transition-colors hover:text-silver"
              data-footer-privacy
              href={privacyPath(locale)}
            >
              {getPrivacyContent(locale).title}
            </a>
            <a
              className="inline-flex items-center gap-2 font-semibold text-white transition-colors hover:text-silver"
              href={topHref}
            >
              {footer.backToTop}
              <ArrowIcon className="h-3.5 w-3.5 -rotate-90" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
