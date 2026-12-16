import type { Payload } from "payload";

import type { Locale } from "@/lib/i18n/locales";

/**
 * Server-only. Local API reads of the events pages (M8-02, DECISIONS
 * §2.27). Anonymous, like lib/cms/public-content.ts: no `user`,
 * `overrideAccess: false`, `draft: false`, `fallbackLocale: false`, so
 * Payload access limits `events` to published records
 * (PUBLIC_EVENT_READ) in this locale's text only. `payload` is only the
 * `find` method, so unit tests pass a fake.
 */
type FindPort = Pick<Payload, "find">;

/** Card and visibility fields; no staff-only field beyond the visibility inputs (`enReady`, `_status`). */
export const EVENT_SELECT = {
  title: true,
  slug: true,
  summary: true,
  startsAt: true,
  startsAt_tz: true,
  endsAt: true,
  location: true,
  registrationUrl: true,
  image: true,
  enReady: true,
  _status: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** The event page also reads its sections. */
export const EVENT_DETAIL_SELECT = { ...EVENT_SELECT, sections: true } as const;

/** The populated image: the fields of a cover only. */
export const EVENT_POPULATE = {
  media: { url: true, alt: true, width: true, height: true, mimeType: true },
} as const;

/** Every published event in this locale, in id order (the view model filters and sorts them). */
export async function findPublicEvents(payload: FindPort, locale: Locale) {
  const result = await payload.find({
    collection: "events",
    select: EVENT_SELECT,
    populate: EVENT_POPULATE,
    sort: "id",
    depth: 1,
    pagination: false,
    locale,
    fallbackLocale: false,
    draft: false,
    overrideAccess: false,
  });
  return result.docs;
}

/** The published event of this locale with this slug, with its sections; or null. */
export async function findPublicEvent(payload: FindPort, locale: Locale, slug: string) {
  const result = await payload.find({
    collection: "events",
    where: { slug: { equals: slug } },
    select: EVENT_DETAIL_SELECT,
    populate: EVENT_POPULATE,
    limit: 1,
    depth: 1,
    locale,
    fallbackLocale: false,
    draft: false,
    overrideAccess: false,
  });
  return result.docs[0] ?? null;
}

/** The published event with this id in this locale, with the card fields; or null (language switcher and hreflang). */
export async function findPublicEventById(payload: FindPort, id: number, locale: Locale) {
  const result = await payload.find({
    collection: "events",
    where: { id: { equals: id } },
    select: EVENT_SELECT,
    populate: EVENT_POPULATE,
    limit: 1,
    depth: 1,
    locale,
    fallbackLocale: false,
    draft: false,
    overrideAccess: false,
  });
  return result.docs[0] ?? null;
}
