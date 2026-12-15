import Link from "next/link";
import { EventImage } from "@/components/events/event-image";
import type { EventCard as EventCardModel } from "@/lib/events/event-view";

/**
 * One event card of the events index (M8-02, DECISIONS §2.27 answers 4, 9,
 * 12). Server component, no data access. Structure kept by any restyling
 * (asserted by tests/integration/events.test.ts): `<article data-event-card
 * data-event-status="upcoming|past">` with the image, the date and time in
 * the event's zone with its label (`<time>`), a heading that links to the
 * event page (the link covers the whole card), a summary clamped to two
 * lines and the place when set. `as` is the heading level under the page
 * H1 or the section H2. Plain text only (no markup from the CMS).
 */
export function EventCard({ event, as: Heading = "h2" }: { event: EventCardModel; as?: "h2" | "h3" }) {
  return (
    <article
      className="relative flex flex-col gap-4"
      data-event-card
      data-event-slug={event.slug}
      data-event-status={event.upcoming ? "upcoming" : "past"}
    >
      <EventImage image={event.image} />
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold leading-snug text-brand-700">
          <time dateTime={event.startsAt}>{event.when}</time>
        </p>
        <Heading className="text-xl font-bold leading-tight tracking-[-0.01em] text-ink">
          <Link
            className="after:absolute after:inset-0 after:content-[''] hover:underline hover:underline-offset-4"
            data-event-link
            href={event.href}
          >
            {event.title}
          </Link>
        </Heading>
        {event.summary ? <p className="line-clamp-2 text-base leading-relaxed text-muted">{event.summary}</p> : null}
        {event.location ? (
          <p className="text-sm font-semibold text-ink-soft" data-event-location>
            {event.location}
          </p>
        ) : null}
      </div>
    </article>
  );
}
