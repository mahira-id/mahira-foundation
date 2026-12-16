import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { OpportunityGrid, OpportunityGridFallback } from "@/components/join/opportunity-grid";
import { AboutNavLink } from "@/components/site/header-about-link";
import { LocaleHeader } from "@/components/site/locale-header";
import { getJoinIndex, JoinReadError, type JoinIndexResult } from "@/lib/cms/public-content";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { isLocale, otherLocale, type Locale } from "@/lib/i18n/locales";
import { joinPath } from "@/lib/join/opportunity-view";
import { joinIndexMetadata, NOINDEX_FOLLOW } from "@/lib/seo/metadata";
import { isCmsEnabled } from "@/payload/env";
/**
 * Join index `/{locale}/join` (M8-03, DECISIONS §2.27 request 3, 5; answers
 * 4, 19, 20): the open positions as a 4/2/1-column grid of cards, each with
 * an Apply link to its own page. With no visible position the page shows
 * only the text "Belum ada posisi yang dibuka." (no grid). The page exists
 * in both locales while the CMS is on, also with no position, and is
 * indexable; with the CMS off proxy.ts answers 404 first (the check here
 * keeps it closed without the proxy). The shell (header, H1, intro) is
 * static; the positions are read at request time inside Suspense (skeleton
 * cards as the fallback), so every state answers 200 and a failed read is
 * the error state with `noindex` (generateMetadata), as on the events index.
 */
type Props = { params: Promise<{ locale: string }> };
/** The cached read, with a failed read as "error" (any other error is rethrown, e.g. Next's own). */
async function readIndex(locale: Locale): Promise<JoinIndexResult | null | "error"> {
  try {
    return await getJoinIndex(locale);
  } catch (error) {
    if (error instanceof JoinReadError) return "error";
    throw error;
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale) || !isCmsEnabled()) return {};
  const { title, intro } = getDictionary(locale).join;
  await connection();
  if ((await readIndex(locale)) === "error") return { title, robots: NOINDEX_FOLLOW };
  return joinIndexMetadata(locale, { title, description: intro });
}
export default async function JoinPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || !isCmsEnabled()) notFound();
  const dictionary = getDictionary(locale).join;
  return (
    <>
      <LocaleHeader
        aboutLink={<AboutNavLink locale={locale} />}
        locale={locale}
        switcher={{ href: joinPath(otherLocale(locale)), unavailable: false }}
      />
      <main className="container-editorial py-16" data-join-page id="main">
        <h1 className="text-4xl font-bold tracking-tight">{dictionary.title}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{dictionary.intro}</p>
        <div className="mt-10">
          <Suspense
            fallback={
              <>
                <p className="sr-only">{dictionary.loading}</p>
                <OpportunityGridFallback />
              </>
            }
          >
            <JoinResults locale={locale} />
          </Suspense>
        </div>
      </main>
    </>
  );
}
async function JoinResults({ locale }: { locale: Locale }) {
  // Request-time data: keeps the CMS query out of the build prerender.
  await connection();
  const result = await readIndex(locale);
  const dictionary = getDictionary(locale);
  if (result === "error" || !result) {
    return (
      <div data-join-error-state>
        <h2 className="text-2xl font-bold tracking-tight text-ink">{dictionary.join.errorTitle}</h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{dictionary.detail.errorBody}</p>
        <div className="mt-8">
          {/* A plain link: a full page load is the reload, with or without JavaScript. */}
          <a className="btn btn-primary" href={joinPath(locale)}>
            {dictionary.detail.reload}
          </a>
        </div>
      </div>
    );
  }
  if (result.cards.length === 0) {
    return (
      <p className="max-w-2xl text-lg leading-relaxed text-ink-soft" data-join-empty>
        {dictionary.join.empty}
      </p>
    );
  }
  return <OpportunityGrid locale={locale} opportunities={result.cards} />;
}
