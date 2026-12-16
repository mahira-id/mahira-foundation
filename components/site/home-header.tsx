import { connection } from "next/server";
import { Suspense } from "react";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { isAuthEnabled } from "@/lib/auth/env";
import { authPagePath } from "@/lib/auth/routes";
import { getAboutHref } from "@/lib/cms/public-content";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { footerNav, primaryNav } from "@/lib/site/navigation";
import { isCmsEnabled } from "@/payload/env";

/**
 * Header and footer of the homepage `/` (M8-01, DECISIONS §2.27 requests 5,
 * 6, 8). The menu items come from lib/site/navigation.ts: with the CMS on
 * Publikasi and Learning Hub always show, "Tentang" only while the
 * Indonesian About page is visible. The About read is request-time inside
 * Suspense (the page shell stays static, a publish shows without a deploy);
 * the fallback is the same bar without "Tentang". Never throws
 * (`getAboutHref` returns null on failure).
 */
async function HomeChrome({ part }: { part: "header" | "footer" }) {
  await connection();
  const options = { cms: true, aboutHref: await getAboutHref("id"), withHome: true };
  return part === "header" ? <HomeHeaderBar items={primaryNav("id", options)} /> : <Footer home items={footerNav("id", options)} />;
}

function HomeHeaderBar({ items }: { items: ReturnType<typeof primaryNav> }) {
  const cms = isCmsEnabled();
  return (
    <Header
      account={isAuthEnabled() ? { href: authPagePath("id", "account"), label: getDictionary("id").account.navLabel } : undefined}
      cta={{ href: cms ? "/id/publications" : "#publikasi", label: "Jelajahi publikasi" }}
      current="home"
      items={items}
    />
  );
}

export function HomeHeader() {
  const cms = isCmsEnabled();
  const fallback = <HomeHeaderBar items={primaryNav("id", { cms, aboutHref: null, withHome: true })} />;
  if (!cms) return fallback;
  return (
    <Suspense fallback={fallback}>
      <HomeChrome part="header" />
    </Suspense>
  );
}

export function HomeFooter() {
  const cms = isCmsEnabled();
  const fallback = <Footer home items={footerNav("id", { cms, aboutHref: null, withHome: true })} />;
  if (!cms) return fallback;
  return (
    <Suspense fallback={fallback}>
      <HomeChrome part="footer" />
    </Suspense>
  );
}
