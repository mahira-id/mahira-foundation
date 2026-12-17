import { connection } from "next/server";
import { Suspense } from "react";
import { Footer } from "@/components/site/footer";
import { getAboutHref } from "@/lib/cms/public-content";
import type { Locale } from "@/lib/i18n/locales";
import { footerNav } from "@/lib/site/navigation";
import { isCmsEnabled } from "@/payload/env";

/**
 * Footer of the homepages `/` and `/en` (M8-01, DECISIONS §2.27 requests 5,
 * 6, 8; `/en` since Owner 2026-12-17 request 5). The header of the homepage
 * is the shared components/site/site-header.tsx (request 4). The menu items
 * come from lib/site/navigation.ts: with the CMS on Publikasi and Learning
 * Hub always show, "Tentang" / "About" only while the About page of the
 * locale is visible. The About read is request-time inside Suspense (the
 * page shell stays static, a publish shows without a deploy); the fallback
 * is the same footer without it. Never throws (`getAboutHref` returns null
 * on failure).
 */
async function HomeFooterWithAbout({ locale }: { locale: Locale }) {
  await connection();
  const options = { cms: true, aboutHref: await getAboutHref(locale), withHome: true };
  return <Footer home items={footerNav(locale, options)} locale={locale} />;
}

export function HomeFooter({ locale = "id" }: { locale?: Locale }) {
  const cms = isCmsEnabled();
  const fallback = <Footer home items={footerNav(locale, { cms, aboutHref: null, withHome: true })} locale={locale} />;
  if (!cms) return fallback;
  return (
    <Suspense fallback={fallback}>
      <HomeFooterWithAbout locale={locale} />
    </Suspense>
  );
}
