import { EventCard } from "@/components/events/event-card";
import { SkeletonCard } from "@/components/ui/skeleton-card";
import type { EventCard as EventCardModel } from "@/lib/events/event-view";
import type { Locale } from "@/lib/i18n/locales";

const COLUMNS = "grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4";
const MEDIA_ASPECT = "aspect-[1350/1080]";

/**
 * The events grid (M8-02, DECISIONS §2.27 answers 4, 9): 4 columns on
 * desktop, 2 on tablet, 1 on mobile. `data-event-grid` is "upcoming" or
 * "past". `comingSoon` placeholder cards (after the events; only the
 * upcoming grid has them) show the visible words "Coming Soon" on the media
 * area; they are decorative (`aria-hidden`), so the page adds a text note
 * next to the grid. The words are English in both locales, so the Indonesian
 * page marks them `lang="en"`.
 */
export function EventGrid({
  events,
  kind,
  locale,
  comingSoon = 0,
  comingSoonLabel,
  as,
}: {
  events: EventCardModel[];
  kind: "upcoming" | "past";
  locale: Locale;
  comingSoon?: number;
  comingSoonLabel: string;
  as?: "h2" | "h3";
}) {
  return (
    <ul className={COLUMNS} data-event-grid={kind}>
      {events.map((event) => (
        <li key={event.id}>
          <EventCard as={as} event={event} />
        </li>
      ))}
      {Array.from({ length: comingSoon }, (_, index) => (
        <li aria-hidden="true" data-event-coming-soon key={`soon-${index}`} lang={locale === "id" ? "en" : undefined}>
          <SkeletonCard aspect={MEDIA_ASPECT} label={comingSoonLabel} />
        </li>
      ))}
    </ul>
  );
}

/** Four label-less skeleton cards while the index loads (Suspense fallback of the page). */
export function EventGridFallback() {
  return (
    <ul aria-hidden="true" className={COLUMNS} data-event-grid-loading>
      {Array.from({ length: 4 }, (_, index) => (
        <li key={index}>
          <SkeletonCard aspect={MEDIA_ASPECT} />
        </li>
      ))}
    </ul>
  );
}
