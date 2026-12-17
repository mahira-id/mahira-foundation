import { Footer } from "@/components/site/footer";
import type { Locale } from "@/lib/i18n/locales";
import { footerNav } from "@/lib/site/navigation";
import { isCmsEnabled } from "@/payload/env";
/**
 * Footer of the `/{locale}/…` pages (M8-01, DECISIONS §2.27, Owner answer 2
 * of 2026-12-16), rendered by app/[locale]/layout.tsx so that every page of
 * both locales has it. Same list as the homepage footer, in the page
 * locale: Beranda, then (CMS on) Publikasi, Learning Hub, Tentang / About
 * (permanent since the Owner's 2026-12-17 follow-up), Acara and Bergabung.
 * With the CMS off only "Beranda" is listed, because the other pages answer
 * 404.
 */
export function LocaleFooter({ locale }: { locale: Locale }) {
  return <Footer items={footerNav(locale, { cms: isCmsEnabled(), withHome: true })} locale={locale} />;
}
