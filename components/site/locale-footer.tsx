import { connection } from "next/server";
import { Suspense } from "react";
import { Footer } from "@/components/site/footer";
import { getAboutHref } from "@/lib/cms/public-content";
import type { Locale } from "@/lib/i18n/locales";
import { footerNav } from "@/lib/site/navigation";
import { isCmsEnabled } from "@/payload/env";
/**
 * Footer of the `/{locale}/…` pages (M8-01, DECISIONS §2.27, Owner answer 2
 * of 2026-12-16), rendered by app/[locale]/layout.tsx so that every page of
 * both locales has it. Same list as the homepage footer, in the page
 * locale: Beranda, then (CMS on) Publikasi, Learning Hub and, only while the
 * About page of that locale is visible, Tentang / About. The About read is
 * request-time inside Suspense (the layout shell stays static, a publish
 * shows without a deploy); the fallback is the same footer without it.
 * `getAboutHref` never throws. With the CMS off only "Beranda" is listed,
 * because the other pages answer 404.
 */
async function LocaleFooterWithAbout({ locale }: { locale: Locale }) {
  await connection();
  const aboutHref = await getAboutHref(locale);
  return <Footer items={footerNav(locale, { cms: true, aboutHref, withHome: true })} locale={locale} />;
}
export function LocaleFooter({ locale }: { locale: Locale }) {
  const cms = isCmsEnabled();
  const fallback = <Footer items={footerNav(locale, { cms, aboutHref: null, withHome: true })} locale={locale} />;
  if (!cms) return fallback;
  return (
    <Suspense fallback={fallback}>
      <LocaleFooterWithAbout locale={locale} />
    </Suspense>
  );
}
