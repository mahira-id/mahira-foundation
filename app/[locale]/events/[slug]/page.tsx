import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EventDetail } from "@/components/events/event-detail";
import { AboutNavLink } from "@/components/site/header-about-link";
import { LocaleHeader } from "@/components/site/locale-header";
import { EventReadError, getEvent, type EventResult } from "@/lib/cms/public-content";
import { eventsPath } from "@/lib/events/event-view";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { isLocale, otherLocale, type Locale } from "@/lib/i18n/locales";
import { eventMetadata, NOINDEX_FOLLOW } from "@/lib/seo/metadata";
import { isCmsEnabled } from "@/payload/env";
import { SLUG_PATTERN } from "@/payload/fields/slug";

/**
 * Event page (M8-02, DECISIONS §2.27 answers 10-12, 19-20): only an event
 * visible in this locale (published, that locale's title, summary and slug,
 * a valid start; EN also "Versi EN siap tayang") has a page at
 * `/{locale}/events/{slug}`; everything else is notFound(). Registration is
 * an external link; the page never takes a registration itself. With the CMS
 * off proxy.ts answers 404 first. No staff preview in this run (known limit)
 * and no slug history (a published event's slug must not change).
 *
 * Same HTTP contract as the Learning Hub detail (DECISIONS §2.11 P7 A as
 * amended 2026-11-13): 200 + noindex + app/[locale]/not-found.tsx for
 * not-found (a real 404 for the `htmlLimitedBots` crawlers), the error state
 * rendered here = 200 + noindex for a failed read. `instant = false`. Read at
 * request time: a publish shows without a deploy, and upcoming or past is
 * computed from the dates at each request.
 */
export const instant = false;

type Props = { params: Promise<{ locale: string; slug: string }> };

/** The cached read, with a failed read as "error" (any other error is rethrown, e.g. Next's own). */
async function readEvent(locale: Locale, slug: string): Promise<EventResult | null | "error"> {
  try {
    return await getEvent(locale, slug);
  } catch (error) {
    if (error instanceof EventReadError) return "error";
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !SLUG_PATTERN.test(slug) || !isCmsEnabled()) return {};
  await connection();
  const result = await readEvent(locale, slug);
  if (result === "error") return { robots: NOINDEX_FOLLOW };
  if (!result) return {};
  return eventMetadata(result.event, result.alternates);
}

export default async function EventPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !SLUG_PATTERN.test(slug) || !isCmsEnabled()) notFound();
  // Request-time data: keeps the CMS query out of the build prerender.
  await connection();
  const result = await readEvent(locale, slug);
  if (result === "error") {
    const dictionary = getDictionary(locale);
    return (
      <>
        <LocaleHeader aboutLink={<AboutNavLink locale={locale} />} locale={locale} />
        <main className="container-editorial py-16" data-event-error id="main">
          <h1 className="text-3xl font-bold tracking-tight text-ink">{dictionary.events.errorTitle}</h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{dictionary.detail.errorBody}</p>
          <div className="mt-8">
            {/* A plain link: a full page load is the reload, with or without JavaScript. */}
            <a className="btn btn-primary" href={`${eventsPath(locale)}/${slug}`}>
              {dictionary.detail.reload}
            </a>
          </div>
        </main>
      </>
    );
  }
  if (!result) notFound();
  const counterpart = result.alternates[otherLocale(locale)];
  // Without a counterpart the switcher goes to the other index and says the event is not available there.
  const switcher = counterpart ? { href: counterpart, unavailable: false } : { href: eventsPath(otherLocale(locale)), unavailable: true };
  return (
    <>
      <LocaleHeader aboutLink={<AboutNavLink locale={locale} />} locale={locale} switcher={switcher} />
      <EventDetail event={result.event} />
    </>
  );
}
