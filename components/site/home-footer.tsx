import { connection } from "next/server";
import { Suspense } from "react";
import { Footer } from "@/components/site/footer";
import { getAboutHref } from "@/lib/cms/public-content";
import { footerNav } from "@/lib/site/navigation";
import { isCmsEnabled } from "@/payload/env";

/**
 * Footer of the homepage `/` (M8-01, DECISIONS §2.27 requests 5, 6, 8). The
 * header of the homepage is the shared components/site/site-header.tsx
 * (Owner 2026-12-17 request 4). The menu items come from
 * lib/site/navigation.ts: with the CMS on Publikasi and Learning Hub always
 * show, "Tentang" only while the Indonesian About page is visible. The About
 * read is request-time inside Suspense (the page shell stays static, a
 * publish shows without a deploy); the fallback is the same footer without
 * "Tentang". Never throws (`getAboutHref` returns null on failure).
 */
async function HomeFooterWithAbout() {
  await connection();
  const options = { cms: true, aboutHref: await getAboutHref("id"), withHome: true };
  return <Footer home items={footerNav("id", options)} />;
}

export function HomeFooter() {
  const cms = isCmsEnabled();
  const fallback = <Footer home items={footerNav("id", { cms, aboutHref: null, withHome: true })} />;
  if (!cms) return fallback;
  return (
    <Suspense fallback={fallback}>
      <HomeFooterWithAbout />
    </Suspense>
  );
}
