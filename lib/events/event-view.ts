import { paragraphs, text, toStructuredSections, type SectionDoc, type StructuredSection, type Text } from "@/lib/content/structured-sections";
import { eventTime, isRegistrationUrl } from "@/lib/events/event-fields";
import type { Locale } from "@/lib/i18n/locales";
import { coverOf, type MediaRelation, type PublicationCoverImage } from "@/lib/publications/cover";
import { SLUG_PATTERN } from "@/payload/fields/slug";

/**
 * Events view model (M8-02, DECISIONS §2.27; Owner answers 9–12, 19–20).
 * Pure: no I/O, no Payload import at runtime. lib/cms/public-content.ts
 * reads the `events` collection anonymously (published only, one locale,
 * no fallback) and maps it here; the pages under app/[locale]/events render
 * the result. The collection's validators are in lib/events/event-fields.ts
 * (the Payload config loads that module, not this one).
 *
 * - An event shows in a locale only when isEventVisible: published, that
 *   locale's title, summary and a valid slug, a valid `startsAt`; EN also
 *   "Versi EN siap tayang" (DEC-004 hybrid, no fallback).
 * - Upcoming or past is computed at request time (answer 11): upcoming
 *   while `endsAt` (else `startsAt`) is not before `now`, so an ongoing
 *   event is upcoming. Upcoming events by `startsAt` ascending, past ones
 *   by `startsAt` descending (then id).
 * - Times are shown in the event's own timezone with its label WIB, WITA
 *   or WIT (answer 12); `endsAt` uses the zone of `startsAt`.
 * - The upcoming grid is padded with "Coming Soon" cards up to four
 *   (comingSoonCount; request 4, answer 4).
 * - The registration link is external and only offered while the event is
 *   upcoming (answer 10).
 */

/** Columns of the events grid on desktop; the upcoming grid is padded with "Coming Soon" cards up to this many. */
export const EVENT_GRID_SIZE = 4;

/** Label of each timezone an event may use (payload/collections/Events.ts EVENT_TIMEZONES). */
export const EVENT_ZONE_LABELS = {
  "Asia/Jakarta": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
} as const;

export type EventTimeZone = keyof typeof EVENT_ZONE_LABELS;
export type EventZoneLabel = (typeof EVENT_ZONE_LABELS)[EventTimeZone];

/** Payload's `defaultTimezone` of `startsAt` (and the column default), used when the stored zone is missing. */
export const DEFAULT_EVENT_TIME_ZONE: EventTimeZone = "Asia/Jakarta";

/** An `events` record as one locale's Local API read returns it (EVENT_SELECT; sections on the detail page only). */
export type EventDoc = {
  id: number;
  title?: Text;
  slug?: Text;
  summary?: Text;
  sections?: SectionDoc[] | null;
  startsAt?: string | null;
  /** Payload's timezone sibling of `startsAt` (column `startsat_tz`). */
  startsAt_tz?: string | null;
  endsAt?: string | null;
  location?: Text;
  registrationUrl?: Text;
  image?: MediaRelation;
  enReady?: boolean | null;
  _status?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type EventCard = {
  id: number;
  slug: string;
  /** `/{locale}/events/{slug}`. */
  href: string;
  title: string;
  /** The summary as one line (paragraphs joined by a space). */
  summary: string;
  /** `startsAt` as an ISO string (`<time dateTime>`). */
  startsAt: string;
  /** `endsAt` as an ISO string, or null without a valid end not before the start. */
  endsAt: string | null;
  timeZone: EventTimeZone;
  zoneLabel: EventZoneLabel;
  /** Date and time in the event's zone with its label (formatEventWhen). */
  when: string;
  location: string | null;
  /** The uploaded image (1080 × 1350 portrait by default), or null: the page shows the branded placeholder. */
  image: PublicationCoverImage | null;
  upcoming: boolean;
};

export type EventPage = EventCard & {
  locale: Locale;
  /** The summary as paragraphs; `summary` (one line) is the meta description. */
  intro: string[];
  sections: StructuredSection[];
  /** The external registration link while the event is upcoming and the URL is a valid https URL; else null. */
  registrationUrl: string | null;
};

/** Events entries of /sitemap.xml: both index pages (always, while the CMS is on) and every visible event page. */
export type EventsSitemap = {
  indexes: { locale: Locale; lastModified: string | null }[];
  events: { locale: Locale; slug: string; lastModified: string | null }[];
};

/** Public path of the events index of a locale (answer 19). */
export function eventsPath(locale: Locale): string {
  return `/${locale}/events`;
}

/** Public path of an event page (answer 10, 19). */
export function eventPath(locale: Locale, slug: string): string {
  return `/${locale}/events/${slug}`;
}

/** The stored timezone when it is one of the event zones, else the default (WIB). */
export function eventTimeZone(value: unknown): EventTimeZone {
  return typeof value === "string" && Object.hasOwn(EVENT_ZONE_LABELS, value) ? (value as EventTimeZone) : DEFAULT_EVENT_TIME_ZONE;
}

function isSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG_PATTERN.test(value);
}

/** Whether visitors see this event in this locale (see the module comment). */
export function isEventVisible(doc: EventDoc | null | undefined, locale: Locale): boolean {
  if (!doc || doc._status !== "published") return false;
  if (!text(doc.title) || !text(doc.summary) || !isSlug(doc.slug)) return false;
  if (eventTime(doc.startsAt) === null) return false;
  return locale === "id" || doc.enReady === true;
}

/** The end when it is valid and not before the start, else null. */
function endOf(doc: EventDoc, start: number): number | null {
  const end = eventTime(doc.endsAt);
  return end !== null && end >= start ? end : null;
}

function startOf(doc: EventDoc): number {
  return eventTime(doc.startsAt) ?? Number.NEGATIVE_INFINITY;
}

/** Upcoming while the end (else the start) is not before `now`: an ongoing event is upcoming. */
function isUpcoming(doc: EventDoc, now: number): boolean {
  const start = startOf(doc);
  return (endOf(doc, start) ?? start) >= now;
}

const DATE_OPTIONS = { weekday: "long", day: "numeric", month: "long", year: "numeric" } as const;
const TIME_OPTIONS = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;

/**
 * Date and time of an event in its own zone, with the zone label:
 * "Senin, 11 Januari 2027, 09.00 WIB", "…, 09.00–12.00 WIB" on one day,
 * "…, 09.00 – Selasa, 12 Januari 2027, 17.00 WIB" over several days
 * (EN: "Monday, 11 January 2027, 09:00 WIB"). An end before the start, or
 * an invalid one, is left out; an invalid start gives "".
 */
export function formatEventWhen(
  locale: Locale,
  startsAt: string | Date,
  endsAt: string | Date | null | undefined,
  timeZone: EventTimeZone,
): string {
  const start = eventTime(startsAt);
  if (start === null) return "";
  const tag = locale === "id" ? "id-ID" : "en-GB";
  const date = new Intl.DateTimeFormat(tag, { ...DATE_OPTIONS, timeZone });
  const time = new Intl.DateTimeFormat(tag, { ...TIME_OPTIONS, timeZone });
  const label = EVENT_ZONE_LABELS[timeZone];
  const startDate = date.format(start);
  const startTime = time.format(start);
  const end = eventTime(endsAt);
  if (end === null || end <= start) return `${startDate}, ${startTime} ${label}`;
  const endDate = date.format(end);
  const endTime = time.format(end);
  if (endDate === startDate) return `${startDate}, ${startTime}–${endTime} ${label}`;
  return `${startDate}, ${startTime} – ${endDate}, ${endTime} ${label}`;
}

/** A visible event as a card at `now` (call after isEventVisible). */
export function toEventCard(doc: EventDoc, locale: Locale, now: number): EventCard {
  const start = startOf(doc);
  const end = endOf(doc, start);
  const timeZone = eventTimeZone(doc.startsAt_tz);
  const slug = doc.slug as string;
  return {
    id: doc.id,
    slug,
    href: eventPath(locale, slug),
    title: text(doc.title) ?? "",
    summary: paragraphs(doc.summary).join(" "),
    startsAt: new Date(start).toISOString(),
    endsAt: end === null ? null : new Date(end).toISOString(),
    timeZone,
    zoneLabel: EVENT_ZONE_LABELS[timeZone],
    when: formatEventWhen(locale, new Date(start), end === null ? null : new Date(end), timeZone),
    location: text(doc.location),
    image: coverOf(doc.image),
    upcoming: isUpcoming(doc, now),
  };
}

/** A visible event as its page renders it at `now` (call after isEventVisible). */
export function toEventPage(doc: EventDoc, locale: Locale, now: number): EventPage {
  const card = toEventCard(doc, locale, now);
  return {
    ...card,
    locale,
    intro: paragraphs(doc.summary),
    sections: toStructuredSections(doc.sections, null).sections,
    registrationUrl: card.upcoming && isRegistrationUrl(doc.registrationUrl) ? doc.registrationUrl : null,
  };
}

/** The visible events of a locale at `now`: upcoming first by start, then past ones, newest first. */
export function splitEvents(docs: EventDoc[], locale: Locale, now: number): { upcoming: EventCard[]; past: EventCard[] } {
  const visible = docs.filter((doc) => isEventVisible(doc, locale));
  const upcoming = visible.filter((doc) => isUpcoming(doc, now)).sort((a, b) => startOf(a) - startOf(b) || a.id - b.id);
  const past = visible.filter((doc) => !isUpcoming(doc, now)).sort((a, b) => startOf(b) - startOf(a) || b.id - a.id);
  return {
    upcoming: upcoming.map((doc) => toEventCard(doc, locale, now)),
    past: past.map((doc) => toEventCard(doc, locale, now)),
  };
}

/** "Coming Soon" cards that fill the upcoming grid up to EVENT_GRID_SIZE (0 events: 4). */
export function comingSoonCount(upcoming: number): number {
  return Math.max(0, EVENT_GRID_SIZE - upcoming);
}
