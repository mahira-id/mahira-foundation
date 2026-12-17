import { connection } from "next/server";
import { Suspense } from "react";
import { SiteHeaderBar, type SiteHeaderProps } from "@/components/site/site-header-bar";
import { getAboutHref } from "@/lib/cms/public-content";
import { isCmsEnabled } from "@/payload/env";

export type { SiteHeaderProps } from "@/components/site/site-header-bar";

/**
 * The one site header of `/`, `/en` and every `/{locale}/…` page (Owner
 * 2026-12-17 requests 3 to 5; it replaced the separate homepage and locale
 * headers). The markup and the mobile menu are in components/site/header.tsx,
 * the menu data in components/site/site-header-bar.tsx; this server
 * component adds the About link.
 *
 * Tentang / About shows only while the About page of the locale is
 * visible. That read is request-time inside Suspense, so the page shell
 * stays static and a publish shows without a deploy; the fallback is the
 * same bar without "Tentang". `getAboutHref` never throws. Server only:
 * client components (error boundaries) use SiteHeaderBar.
 */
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
