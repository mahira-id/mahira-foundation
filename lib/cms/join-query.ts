import type { Payload } from "payload";

import type { Locale } from "@/lib/i18n/locales";

/**
 * Server-only. Local API reads of the Join pages and the form endpoint
 * (M8-03, DECISIONS §2.27). Anonymous, like lib/cms/public-content.ts: no
 * `user`, `overrideAccess: false`, `draft: false`, `fallbackLocale: false`,
 * so Payload access limits `opportunities` to published records
 * (PUBLIC_OPPORTUNITY_READ) in this locale's text only, and the
 * `join-settings` global to its anonymous Local API read
 * (isStaffOrAnonymousLocalRead). `payload` is only the methods used, so
 * unit tests pass a fake. Applications and CVs are never read here: they
 * are Admin-only.
 */
type FindPort = Pick<Payload, "find">;
type GlobalPort = Pick<Payload, "findGlobal">;

/** Card and visibility fields; no staff-only field beyond the visibility inputs (`enReady`, `_status`). */
export const OPPORTUNITY_SELECT = {
  title: true,
  slug: true,
  summary: true,
  location: true,
  sortOrder: true,
  enReady: true,
  _status: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** The apply page also reads the sections. */
export const OPPORTUNITY_DETAIL_SELECT = { ...OPPORTUNITY_SELECT, sections: true } as const;

/** Every published opportunity in this locale, in id order (the view model filters and sorts them). */
export async function findPublicOpportunities(payload: FindPort, locale: Locale) {
  const result = await payload.find({
    collection: "opportunities",
    select: OPPORTUNITY_SELECT,
    sort: "id",
    depth: 0,
    pagination: false,
    locale,
    fallbackLocale: false,
    draft: false,
    overrideAccess: false,
  });
  return result.docs;
}

/** The published opportunity of this locale with this slug, with its sections; or null. */
export async function findPublicOpportunity(payload: FindPort, locale: Locale, slug: string) {
  const result = await payload.find({
    collection: "opportunities",
    where: { slug: { equals: slug } },
    select: OPPORTUNITY_DETAIL_SELECT,
    limit: 1,
    depth: 0,
    locale,
    fallbackLocale: false,
    draft: false,
    overrideAccess: false,
  });
  return result.docs[0] ?? null;
}

/** The published opportunity with this id in this locale, with the card fields; or null (form endpoint, language switcher, hreflang). */
export async function findPublicOpportunityById(payload: FindPort, id: number, locale: Locale) {
  const result = await payload.find({
    collection: "opportunities",
    where: { id: { equals: id } },
    select: OPPORTUNITY_SELECT,
    limit: 1,
    depth: 0,
    locale,
    fallbackLocale: false,
    draft: false,
    overrideAccess: false,
  });
  return result.docs[0] ?? null;
}

/** The open/close switch of the form, read anonymously; true only when it is checked. */
export async function findApplicationsOpen(payload: GlobalPort): Promise<boolean> {
  const settings = await payload.findGlobal({
    slug: "join-settings",
    select: { applicationsOpen: true },
    depth: 0,
    overrideAccess: false,
  });
  return settings.applicationsOpen === true;
}
