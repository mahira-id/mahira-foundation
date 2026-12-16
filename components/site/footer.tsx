import { Logo } from "@/components/brand/mahira";
import { ArrowIcon } from "@/components/ui/icons";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import { getPrivacyContent, privacyPath } from "@/lib/privacy/privacy-content";
import type { NavItem } from "@/lib/site/navigation";
/**
 * Site footer. `items` (M8-01, DECISIONS §2.27 requests 5, 8): the "Jelajahi"
 * list from lib/site/navigation.ts `footerNav`; every item opens a page.
 * Acara and Bergabung join this list with their pages (M8-02, M8-03), not the
 * header.
 *
 * `home` is the homepage `/` (Indonesian only): its logo and "back to top"
 * links stay on the page and it keeps the language note ("English segera").
 * Without it the footer is the one of the `/{locale}/…` pages (§2.27, Owner
 * answer 2 of 2026-12-16): the texts come from the dictionary of `locale`,
 * the list links stay in that locale, and the language switch stays in the
 * header (it knows the counterpart page, DEC-005). Every link that leaves
 * an English page for the Indonesian homepage (`/`, the logo and the
 * "Beranda" item) carries `hrefLang="id"`.
 */
export function Footer({ items, locale = "id", home = false }: { items: NavItem[]; locale?: Locale; home?: boolean }) {
  const { footer } = getDictionary(locale);
  const topHref = home ? "#beranda" : "#";
  const logoLinkProps = home ? { href: "#beranda" } : { href: "/", hrefLang: locale === "id" ? undefined : "id" };
  return (
    <footer className="on-dark mt-auto border-t-2 border-orange bg-ink text-silver" data-site-footer={locale}>
      <div className="container-editorial py-14 md:py-16">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <a
              aria-label={home ? undefined : getDictionary(locale).homeLinkLabel}
              className="inline-block"
              {...logoLinkProps}
            >
              <Logo className="h-8 w-auto" tone="silver" />
            </a>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-silver">{footer.about}</p>
            <p className="mt-6 text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-silver">{footer.development}</p>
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
                      hrefLang={item.href === "/" && locale !== "id" ? "id" : undefined}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            {home ? (
              <div className="col-span-2 sm:col-span-1">
                <h2 className="eyebrow text-silver">Bahasa</h2>
                <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                  <span aria-current="true" className="text-white">
                    Indonesia
                  </span>
                  <span aria-hidden="true" className="text-white/35">
                    /
                  </span>
                  <span className="inline-flex items-baseline gap-1.5 text-silver/80" lang="en">
                    English
                    <span className="text-[0.625rem] uppercase tracking-[0.12em] text-silver/70">segera</span>
                  </span>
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
