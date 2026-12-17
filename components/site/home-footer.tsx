import { Footer } from "@/components/site/footer";
import type { Locale } from "@/lib/i18n/locales";
import { footerNav } from "@/lib/site/navigation";
import { isCmsEnabled } from "@/payload/env";
/**
 * Footer of the homepages `/` and `/en` (M8-01, DECISIONS §2.27 requests 5,
 * 6, 8; `/en` since Owner 2026-12-17 request 5). The header of the homepage
 * is the shared components/site/site-header.tsx (request 4). The menu items
 * come from lib/site/navigation.ts: with the CMS on Publikasi, Learning Hub
 * and Tentang / About always show (Tentang is permanent since the Owner's
 * 2026-12-17 follow-up, so the footer reads no CMS data).
 */
export function HomeFooter({ locale = "id" }: { locale?: Locale }) {
  return <Footer home items={footerNav(locale, { cms: isCmsEnabled(), withHome: true })} locale={locale} />;
}
