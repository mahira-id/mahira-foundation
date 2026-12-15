import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventGrid, EventGridFallback } from "@/components/events/event-grid";
import { AboutNavLink } from "@/components/site/header-about-link";
import { LocaleHeader } from "@/components/site/locale-header";
import { EventReadError, getEventsIndex, type EventsIndexResult } from "@/lib/cms/public-content";
import { eventsPath } from "@/lib/events/event-view";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { isLocale, otherLocale, type Locale } from "@/lib/i18n/locales";
import { eventsIndexMetadata, NOINDEX_FOLLOW } from "@/lib/seo/metadata";
import { isCmsEnabled } from "@/payload/env";

/**
 * Events index `/{locale}/events` (M8-02, DECISIONS §2.27 requests 4, 5;
 * answers 4, 9-12, 19-20): upcoming events first as a 4/2/1-column grid
 * padded with "Coming Soon" cards up to four, past events in a separate
 * section below (hidden while empty). The page exists in both locales while
 * the CMS is on, also with no event, and is indexable; with the CMS off
 * proxy.ts answers 404 first (the check here keeps it closed without the
 * proxy). The shell (header, H1, intro) is static; the events are read at
 * request time inside Suspense (skeleton cards as the fallback), so every
 * state answers 200 and a failed read is the error state with `noindex`
 * (generateMetadata), as on the publication index. Upcoming or past is
 * computed at request time from the dates (answer 11).
 */
type Props = { params: Promise<{ locale: string }> };

/** The cached read, with a failed read as "error" (any other error is rethrown, e.g. Next's own). */
async function readIndex(locale: Locale): Promise<EventsIndexResult | null | "error"> {
  try {
    return await getEventsIndex(locale);
  } catch (error) {
    if (error instanceof EventReadError) return "error";
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale) || !isCmsEnabled()) return {};
  const { title, intro } = getDictionary(locale).events;
  await connection();
  if ((await readIndex(locale)) === "error") return { title, robots: NOINDEX_FOLLOW };
  return eventsIndexMetadata(locale, { title, description: intro });
}

export default async function EventsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || !isCmsEnabled()) notFound();
  const dictionary = getDictionary(locale).events;
  return (
    <>
      <LocaleHeader
        aboutLink={<AboutNavLink locale={locale} />}
        locale={locale}
        switcher={{ href: eventsPath(otherLocale(locale)), unavailable: false }}
      />
      <main className="container-editorial py-16" data-events-page id="main">
        <h1 className="text-4xl font-bold tracking-tight">{dictionary.title}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{dictionary.intro}</p>
        <div className="mt-10">
          <Suspense
            fallback={
              <>
                <p className="sr-only">{dictionary.loading}</p>
                <EventGridFallback />
              </>
            }
          >
            <EventsResults locale={locale} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function EventsResults({ locale }: { locale: Locale }) {
  // Request-time data: keeps the CMS query out of the build prerender.
  await connection();
  const result = await readIndex(locale);
  const dictionary = getDictionary(locale);
  if (result === "error" || !result) {
    return (
      <div data-events-error>
        <h2 className="text-2xl font-bold tracking-tight text-ink">{dictionary.events.errorTitle}</h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{dictionary.detail.errorBody}</p>
        <div className="mt-8">
          {/* A plain link: a full page load is the reload, with or without JavaScript. */}
          <a className="btn btn-primary" href={eventsPath(locale)}>
            {dictionary.detail.reload}
          </a>
        </div>
      </div>
    );
  }
  const { upcoming, past, comingSoon } = result;
  return (
    <>
      <EventGrid
        comingSoon={comingSoon}
        comingSoonLabel={dictionary.events.comingSoon}
        events={upcoming}
        kind="upcoming"
        locale={locale}
      />
      {comingSoon > 0 ? (
        <p className="mt-8 max-w-2xl text-base leading-relaxed text-muted" data-event-coming-soon-note>
          {dictionary.events.comingSoonNote}
        </p>
      ) : null}
      {past.length > 0 ? (
        <section aria-labelledby="events-past" className="mt-16 border-t border-line pt-12" data-event-past>
          <h2 className="text-2xl font-bold tracking-tight text-ink" id="events-past">
            {dictionary.events.pastHeading}
          </h2>
          <div className="mt-8">
            <EventGrid as="h3" comingSoonLabel={dictionary.events.comingSoon} events={past} kind="past" locale={locale} />
          </div>
        </section>
      ) : null}
    </>
  );
}
