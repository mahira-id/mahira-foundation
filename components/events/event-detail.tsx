import Link from "next/link";
import { MahiraMark } from "@/components/brand/mahira";
import { Paragraphs, Section } from "@/components/content/structured-sections";
import { EventImage } from "@/components/events/event-image";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { eventsPath, type EventPage } from "@/lib/events/event-view";

/**
 * One event `/{locale}/events/{slug}` (M8-02, DECISIONS §2.27 answers 10, 12).
 * Server component, no data access. Structure kept by any restyling
 * (asserted by tests/integration/events.test.ts): `<main id="main"
 * data-event-page="upcoming|past">`, one H1 (the title), the date and time
 * in the event's zone with its label (`<time data-event-when>`), the place
 * `data-event-location` when set, the image, the summary paragraphs, the
 * external registration link `a[data-event-register]` only while the event
 * is upcoming and the URL is a valid https URL (no on-site registration),
 * `p[data-event-ended]` once it is over, and one `section[data-event-section]`
 * per structured section. All text is plain (no markup from the CMS).
 */
export function EventDetail({ event }: { event: EventPage }) {
  const labels = getDictionary(event.locale).events;
  return (
    <main data-event-page={event.upcoming ? "upcoming" : "past"} id="main">
      <header className="on-dark relative overflow-hidden bg-brand-500 text-white" data-event-hero>
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-80" />
        <MahiraMark
          aria-hidden="true"
          className="pointer-events-none absolute -right-48 top-1/2 hidden h-[36rem] w-auto -translate-y-1/2 text-white/[0.045] lg:block"
        />
        <div className="container-editorial relative pt-14 pb-16 sm:pt-16 sm:pb-20 lg:pt-24 lg:pb-28">
          <p className="eyebrow text-white">
            <Link className="underline-offset-4 hover:underline" href={eventsPath(event.locale)}>
              {labels.backToIndex}
            </Link>
          </p>
          <h1 className="mt-6 max-w-4xl text-[clamp(2.25rem,5.4vw,4.75rem)] font-extrabold leading-[1] tracking-[-0.04em] text-balance">{event.title}</h1>
          <dl className="mt-8 grid max-w-2xl gap-4 text-base text-white sm:text-lg">
            <div>
              <dt className="eyebrow text-white">{labels.when}</dt>
              <dd className="mt-2 font-semibold">
                <time data-event-when dateTime={event.startsAt}>
                  {event.when}
                </time>
              </dd>
            </div>
            {event.location ? (
              <div>
                <dt className="eyebrow text-white">{labels.location}</dt>
                <dd className="mt-2 font-semibold" data-event-location>
                  {event.location}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
        <div className="relative h-1 bg-brand-700">
          <span className="absolute inset-y-0 left-0 w-24 bg-orange" />
        </div>
      </header>
      <section className="section-space bg-white" data-event-intro>
        <div className="container-editorial">
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <Paragraphs className="max-w-2xl space-y-5 text-lg leading-relaxed text-ink-soft" items={event.intro} />
              <div className="mt-8">
                {event.registrationUrl ? (
                  <a className="btn btn-primary" data-event-register href={event.registrationUrl} rel="noopener noreferrer">
                    {labels.register}
                  </a>
                ) : null}
                {!event.upcoming ? (
                  <p className="text-base font-semibold text-ink" data-event-ended>
                    {labels.ended}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="lg:col-span-5">
              <EventImage image={event.image} priority />
            </div>
          </div>
        </div>
      </section>
      {event.sections.map((section, index) => (
        <Section index={index + 1} key={index} marker="event" section={section} />
      ))}
    </main>
  );
}
