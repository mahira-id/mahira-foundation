import config from "@payload-config";
import type { PostgresAdapter } from "@payloadcms/db-postgres";
import { draftMode, headers } from "next/headers";
import { getPayload } from "payload";
import { cache } from "react";
import { aboutPath, isAboutVisible, toAboutPage, type AboutPage } from "@/lib/about/about-view";
import type { Principal } from "@/lib/access/evaluator";
import { decideFileDownload, type FileDownloadDecision } from "@/lib/access/file-download";
import { isAuthEnabled } from "@/lib/auth/env";
import { findPublicAbout } from "@/lib/cms/about-query";
import { findPublicPublication, findPublicRef, findPublicTitle } from "@/lib/cms/publication-detail-query";
import { findLivePublicationOfFile, findPublicFile } from "@/lib/cms/publication-file-query";
import { FileStorageError, signedFileUrl, type StoredFile } from "@/lib/cms/publication-file-storage";
import { findIndexPage, findIndexRefs, findIndexTerms } from "@/lib/cms/publication-index-query";
import { findSearchRanks } from "@/lib/cms/publication-search-query";
import { findSlugOwner } from "@/lib/cms/publication-slug-query";
import {
  findLiveToolkitOfFile,
  findPublicDetail,
  findPublicLearningHub,
  findPublicResource,
  findPublicResources,
} from "@/lib/cms/learning-hub-query";
import { findPublicEvent, findPublicEventById, findPublicEvents } from "@/lib/cms/events-query";
import { findApplicationsOpen, findPublicOpportunities, findPublicOpportunity, findPublicOpportunityById } from "@/lib/cms/join-query";
import { findSitemapPublications, type SitemapPublication } from "@/lib/cms/sitemap-query";
import { findDraftAbout, findDraftDetail, findDraftPublication, staffFromHeaders } from "@/lib/cms/staff-preview";
import { findPublicToolkitFile } from "@/lib/cms/toolkit-file-query";
import {
  comingSoonCount,
  eventPath,
  eventsPath,
  isEventVisible,
  splitEvents,
  toEventPage,
  type EventCard,
  type EventDoc,
  type EventPage,
  type EventsSitemap,
} from "@/lib/events/event-view";
import { homepageIds, planHomepageTabs, toHomepageContent } from "@/lib/home/homepage-tabs";
import { readErrorLabel, type HomepageData } from "@/lib/home/homepage-view";
import { LOCALES, otherLocale, type Locale } from "@/lib/i18n/locales";
import {
  applyPath,
  isOpportunityVisible,
  joinPath,
  opportunityCards,
  toOpportunityPage,
  type JoinSitemap,
  type OpportunityCard,
  type OpportunityDoc,
  type OpportunityPage,
} from "@/lib/join/opportunity-view";
import {
  catalogTexts,
  emptyCatalog,
  isResourceVisible,
  latestTimestamp,
  learningHubPath,
  newestCards,
  planCatalog,
  resourcePath,
  toGuidePage,
  type CatalogPlan,
  type GuidePage,
  type LearningCard,
  type LearningHubDoc,
  type LearningHubSitemap,
  type ResourceDoc,
} from "@/lib/learning-hub/catalog-view";
import { toolkitFileItems } from "@/lib/learning-hub/toolkit-files";
import { getPublicationAlternates } from "@/lib/publications/alternates";
import { toPublicationDetail, type PublicationDetail } from "@/lib/publications/detail-view";
import type { FileAccessFacts } from "@/lib/publications/file-access";
import {
  buildFacets,
  inIdOrder,
  planIndex,
  termIds,
  toIndexItem,
  toIndexRef,
  type IndexFacets,
  type IndexItem,
  type IndexPlan,
} from "@/lib/publications/index-view";
import { toTsqueryText } from "@/lib/publications/search-terms";
import { redirectPath } from "@/lib/publications/slug-redirect";
import { isCmsEnabled } from "@/payload/env";
import { SLUG_PATTERN } from "@/payload/fields/slug";

export type { EventsSitemap, JoinSitemap, LearningHubSitemap, SitemapPublication };

/**
 * Server-only. Public read layer for locale-prefixed pages (DEC-005, DEC-021).
 *
 * Every read here runs as an anonymous visitor through the Local API, so
 * Payload access control limits publications to published + public
 * (M3-02, P1 A), and since M5-03 also published + `registered` while public
 * accounts are on (payload/access/public-read.ts publicAccessLevels;
 * DECISIONS §2.18 decision 11; never `subscriber`). "Public" below means
 * these levels. No read here depends on a session, so the HTML is the same
 * for every visitor. Rules for public code:
 * - never pass `overrideAccess: true`, `draft: true` or a `user` (the
 *   exceptions, the staff previews of getPublicationDetail and getAboutPage,
 *   go through lib/cms/staff-preview.ts);
 * - always pass `fallbackLocale: false` (no text of another language);
 * - filter linked-entry records by their own `locale` field.
 *
 * The one read outside the Local API is the index search (M3-06, DECISIONS
 * §2.12, ADR-0007): raw SQL in lib/cms/publication-search-query.ts, run by
 * getPublicationIndex only. It is held to the same result in four layers:
 * (1) its WHERE repeats publicPublicationRead and the record `locale` on
 * the main table only; (2) it reads taxonomy names of the route locale only;
 * (3) it returns ids and ranks only, and planIndex keeps the ids that the
 * anonymous scan (findIndexRefs) returned; (4) the rows of the page come
 * from the anonymous findIndexPage.
 *
 * SEO reads (M3-07, DEC-021): the 308 of an old slug reads the slug history
 * `publication-slugs` (rows only say which record last published a URL) and
 * then the target record as an anonymous visitor, so it only names a URL
 * visitors can open; the sitemap and the Open Graph title read published +
 * public records like the detail page.
 *
 * File downloads (M3-08, DECISIONS §2.14; M5-04): the detail page gets the
 * `public` and `registered` files without any storage location
 * (toPublicationDetail), and the download route asks getFileDownload, which
 * reads the file and its publication anonymously, for a `registered` file
 * checks the public session, and only then signs a 60 s URL.
 *
 * About page (M3-09, DECISIONS §2.15): the `about` global is read
 * anonymously too (published version only, this locale only); a locale's
 * page exists only when isAboutVisible (required fields, EN checkbox).
 * getAboutPage, getAboutHref and getPublicAboutLocales share one cached
 * read per locale and request.
 *
 * Learning Hub (M3-11/12, DECISIONS §2.16): `learning-resources` and the
 * `learning-hub` global are read anonymously too (published only, public
 * types only, this locale only); a resource shows in a locale only when
 * isResourceVisible, and a locale's homepage block and sitemap entries
 * exist only with at least one visible resource. Since M8-01 (DECISIONS
 * §2.27) the catalog page exists while the CMS is on, with an empty state
 * (`noindex`) until a resource is visible. The catalog, the link, the
 * homepage block and the sitemap share one cached read per locale and
 * request. Toolkits (M3-13, DECISIONS §2.17): their
 * files reach pages without any storage location (toolkitFileItems), and
 * the toolkit download route asks getPublicToolkitFileDownload, which reads
 * the file and its toolkit anonymously and only then signs a 60 s URL.
 *
 * Events (M8-02, DECISIONS §2.27): `events` is read anonymously too
 * (published only, this locale only, lib/cms/events-query.ts); an event
 * shows in a locale only when isEventVisible (EN also "Versi EN siap
 * tayang"). Upcoming or past is decided at request time from the dates
 * (`Date.now()` after the read; the pages render inside Suspense). The
 * index page of both locales exists while the CMS is on, also without an
 * event. The index and the sitemap share one cached read per locale and
 * request.
 *
 * Join (M8-03, DECISIONS §2.27): `opportunities` is read anonymously too
 * (published only, this locale only, lib/cms/join-query.ts); an
 * opportunity shows in a locale only when isOpportunityVisible (EN also
 * "Versi EN siap tayang"). The index page of both locales exists while the
 * CMS is on, also without an opportunity. The form switch (`join-settings`
 * global) is read anonymously and fails closed (getApplicationsOpen). The
 * form endpoint re-reads the opportunity of a submitted form here
 * (getOpportunityForApplication) before it stores anything; applications
 * and their CVs are written by lib/cms/join-applications.ts and are never
 * read by public code (Admin only).
 *
 * Returns `{ status: "off" }` (detail, redirect, title: `null`; sitemap:
 * `[]`) when the CMS is off (see payload/env.ts).
 */

/**
 * Data of a homepage, `/` (`id`) or `/en` (`en`, Owner 2026-12-17 request
 * 5) (M3-04, DECISIONS §2.7; tabs since M8-01, §2.27 answer 7): the newest
 * publication of the locale (the lead), the Publication Type tabs (up to
 * five rows each, index order), read at request time. The tabs reuse the
 * anonymous index reads of the publication index of that locale
 * (findIndexRefs, findIndexTerms, findIndexPage), so they hold exactly the
 * published + public records visitors can see on `/{locale}/publications`
 * (no fallback locale). Deduplicated per request by React `cache` (the hero
 * cover and the sections both ask). A failed read is logged with the error
 * name only (P3 A) and gives `{ status: "error" }`; the page still answers
 * 200.
 */
export const getHomepageData = cache(async (locale: Locale = "id"): Promise<HomepageData> => {
  if (!isCmsEnabled()) return { status: "off" };
  try {
    const payload = await getPayload({ config });
    const refs = (await findIndexRefs(payload, locale)).map(toIndexRef);
    const types = await findIndexTerms(payload, "publication-types", locale, termIds(refs).types);
    const plan = planHomepageTabs(refs, types, locale);
    const docs = await findIndexPage(payload, locale, homepageIds(plan));
    return { status: "ok", ...toHomepageContent(plan, docs, locale) };
  } catch (error) {
    console.error("[homepage] CMS read failed:", readErrorLabel(error));
    return { status: "error" };
  }
});

export type PublicationIndexResult =
  | { status: "off" }
  | { status: "error" }
  | { status: "ok"; plan: IndexPlan; items: IndexItem[]; facets: IndexFacets };

/**
 * One URL of the publication index `/{locale}/publications` (M3-05,
 * DECISIONS §2.11 P1 A–P5 A; search M3-06, §2.12): state, rows of the page
 * and filter options. `q` is the normalized search text (readIndexQuery).
 * Primitive arguments, so React `cache` gives generateMetadata and the page
 * the same read. A failed read is logged with the error name only (P15 A)
 * and gives `{ status: "error" }`; the page still answers 200 (noindex).
 * Read at request time (no `"use cache"`), so a publish or unpublish shows
 * on the next request.
 */
export const getPublicationIndex = cache(
  async (
    locale: Locale,
    q?: string,
    type?: string,
    topic?: string,
    year?: string,
    page?: string,
  ): Promise<PublicationIndexResult> => {
    if (!isCmsEnabled()) return { status: "off" };
    try {
      const payload = await getPayload({ config });
      const refs = (await findIndexRefs(payload, locale)).map(toIndexRef);
      const ids = termIds(refs);
      const types = await findIndexTerms(payload, "publication-types", locale, ids.types);
      const topics = await findIndexTerms(payload, "topics", locale, ids.topics);
      const facets = buildFacets(refs, types, topics, locale);
      // A search text without any word (only punctuation) matches nothing, without a query.
      const tsquery = q ? toTsqueryText(q) : null;
      const ranks = tsquery
        ? await findSearchRanks((query) => (payload.db as unknown as PostgresAdapter).drizzle.execute(query), locale, tsquery)
        : new Map<number, number>();
      const plan = planIndex({ query: { q, type, topic, year, page }, refs, facets, ranks });
      const docs = await findIndexPage(payload, locale, plan.pageIds);
      const items = inIdOrder(docs, plan.pageIds).map((doc) => toIndexItem(doc, locale));
      return { status: "ok", plan, items, facets };
    } catch (error) {
      console.error("[publications] CMS read failed:", readErrorLabel(error));
      return { status: "error" };
    }
  },
);

/**
 * Thrown by getPublicationDetail, getPublicationRedirect,
 * getSitemapPublications, getPublicPublicationTitle and
 * getFileDownload when the CMS read fails. Fixed message and no cause, so nothing of the database error (host,
 * user) reaches the page or the logs of Next.js.
 */
export class PublicationReadError extends Error {
  constructor() {
    super("Publication could not be loaded");
    this.name = "PublicationReadError";
  }
}

export type PublicationDetailResult = {
  mode: "public" | "preview";
  publication: PublicationDetail;
  /** Paths of the published + public records of the Translation Group, by locale ({} without a counterpart). */
  alternates: Partial<Record<Locale, string>>;
};

/**
 * The detail page `/{locale}/publications/{slug}` (M3-05, DECISIONS §2.11
 * P7 A, P8 A): the published + public record of this locale, or null (the
 * page calls notFound()). Deduplicated per request by React `cache`
 * (generateMetadata and the page). A failed read is logged with the error
 * name only and throws PublicationReadError; the page catches it and renders
 * its error state (P15 A as amended 2026-11-13: HTTP 200 + noindex).
 *
 * Staff preview (P11 A): only in Draft Mode, and only when the request's
 * Payload session is an Editor or Admin (checked on every request), the
 * latest version is read through lib/cms/staff-preview.ts and `mode` is
 * "preview". A Draft Mode cookie without a staff session gets exactly the
 * public result.
 */
export const getPublicationDetail = cache(
  async (locale: Locale, slug: string): Promise<PublicationDetailResult | null> => {
    if (!isCmsEnabled()) return null;
    // Request APIs outside the try: Next's own errors must pass through.
    const { isEnabled } = await draftMode();
    const requestHeaders = isEnabled ? await headers() : null;
    try {
      const payload = await getPayload({ config });
      const staff = requestHeaders ? await staffFromHeaders(payload, requestHeaders) : null;
      const doc = staff
        ? await findDraftPublication(payload, locale, slug, staff)
        : await findPublicPublication(payload, locale, slug);
      if (!doc) return null;
      const alternates = await getPublicationAlternates(payload, doc);
      return { mode: staff ? "preview" : "public", publication: toPublicationDetail(doc, locale), alternates };
    } catch (error) {
      console.error("[publication-detail] CMS read failed:", readErrorLabel(error));
      throw new PublicationReadError();
    }
  },
);

/**
 * Where an old publication URL goes (M3-07, DECISIONS §2.11 P9 A): the
 * current detail path of the record that last published `slug` as public in
 * this locale, when visitors can see that record now (published + public,
 * same locale, read anonymously); else null (the page calls notFound()).
 * The page asks only after getPublicationDetail found nothing, so a live
 * slug always wins over the history. Rows point to the record, so a chain
 * A → B → C gives C in one step. Deduplicated per request by React `cache`
 * (generateMetadata and the page). A failed read is logged with the error
 * name only and throws PublicationReadError (the page's error state).
 */
export const getPublicationRedirect = cache(async (locale: Locale, slug: string): Promise<string | null> => {
  if (!isCmsEnabled()) return null;
  try {
    const payload = await getPayload({ config });
    const owner = await findSlugOwner(payload, locale, slug);
    if (owner === null) return null;
    return redirectPath(locale, slug, await findPublicRef(payload, owner));
  } catch (error) {
    console.error("[publication-redirect] CMS read failed:", readErrorLabel(error));
    throw new PublicationReadError();
  }
});

/**
 * The detail pages of the sitemap (M3-07, DEC-021): every published + public
 * record of both locales with its `updatedAt`, read at request time (no
 * `"use cache"`, so no cache tag to revalidate; a publish or unpublish shows
 * on the next request). A failed read is logged with the error name only and
 * throws PublicationReadError.
 */
export const getSitemapPublications = cache(async (): Promise<SitemapPublication[]> => {
  if (!isCmsEnabled()) return [];
  try {
    const payload = await getPayload({ config });
    return await findSitemapPublications(payload);
  } catch (error) {
    console.error("[sitemap] CMS read failed:", readErrorLabel(error));
    throw new PublicationReadError();
  }
});

/** Runs one CMS read of the file download; a failure is logged with the error name only and throws PublicationReadError. */
async function downloadRead<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    console.error("[file-download] CMS read failed:", readErrorLabel(error));
    throw new PublicationReadError();
  }
}

/**
 * The answer to a publication file download (M3-08, DECISIONS §2.14 items
 * 2, 3 and 6; M5-04, §2.18 decisions 11 and 12; route
 * app/api/files/[fileId]/download), decided by decideFileDownload
 * (lib/access/file-download.ts) on every request:
 * 1. the file is readable anonymously: ready, Access Level `public` or,
 *    while accounts are on, `registered` (publicFileRead);
 * 2. the live version of a publication record lists it and that record is
 *    readable anonymously (publicPublicationRead; `draft: false`, so a file
 *    only in a draft finds nothing and an unpublish applies at once);
 * 3. the file is a ready PDF and the stricter of both levels has a download
 *    now (requiredLevel); for `registered` the public session decides
 *    (`principal`, read only then; a staff session never counts, DEC-009);
 * then, only when allowed, signs a GET URL valid for 60 s that makes
 * storage answer `Content-Disposition: attachment`
 * (lib/cms/publication-file-storage.ts). The storage location stays here:
 * the signed URL leaves only as the route's `Location`. A failed read is
 * logged with the error name only and throws PublicationReadError; a failed
 * signing throws FileStorageError. The URL is never logged. Not cached:
 * every request runs the checks. No download audit in M5 (§2.18 decision 10).
 */
export async function getFileDownload(fileId: number, principal: () => Promise<Principal>): Promise<FileDownloadDecision> {
  if (!isCmsEnabled()) return { kind: "not-found", level: null };
  const payload = await downloadRead(() => getPayload({ config }));
  return decideFileDownload<StoredFile & FileAccessFacts>(fileId, {
    accountsEnabled: isAuthEnabled(),
    findFile: (id) => downloadRead(() => findPublicFile(payload, id)),
    findPublication: (id) => downloadRead(() => findLivePublicationOfFile(payload, id)),
    principal,
    async sign(file) {
      try {
        return await signedFileUrl(file);
      } catch (error) {
        console.error("[file-download] signing failed:", readErrorLabel(error));
        throw new FileStorageError();
      }
    },
  });
}

/**
 * Title of the published + public record of this locale with this slug, or
 * null (M3-07, generated Open Graph image of a detail page). A failed read is
 * logged with the error name only and throws PublicationReadError.
 */
export const getPublicPublicationTitle = cache(async (locale: Locale, slug: string): Promise<string | null> => {
  if (!isCmsEnabled()) return null;
  try {
    const payload = await getPayload({ config });
    return await findPublicTitle(payload, locale, slug);
  } catch (error) {
    console.error("[og-image] CMS read failed:", readErrorLabel(error));
    throw new PublicationReadError();
  }
});

/**
 * Thrown by getAboutPage and getPublicAboutLocales when the CMS read fails
 * (M3-09). Fixed message and no cause, as PublicationReadError.
 */
export class AboutReadError extends Error {
  constructor() {
    super("About page could not be loaded");
    this.name = "AboutReadError";
  }
}

/**
 * The published `about` global in this locale when visitors can see that
 * locale's page (isAboutVisible), else null. Anonymous read; one per locale
 * and request (React `cache`); errors propagate to the caller, which logs
 * the error name only.
 */
const readVisibleAbout = cache(async (locale: Locale) => {
  const payload = await getPayload({ config });
  const doc = await findPublicAbout(payload, locale);
  return doc && isAboutVisible(doc, locale) ? doc : null;
});

export type AboutPageResult = {
  mode: "public" | "preview";
  about: AboutPage;
  /** Paths of both locales' public About pages when both exist; else {} (no hreflang). Always {} in preview. */
  alternates: Partial<Record<Locale, string>>;
};

/**
 * The About page `/{locale}/about` (M3-09, DECISIONS §2.15 decisions 1, 3,
 * 4 + 4b(iii), 7B, 8): the published version of this locale when it is
 * visible, or null (the page calls notFound()). Read at request time, so a
 * publish or unpublish shows on the next request without a deploy (SRS
 * FR-020). Deduplicated per request by React `cache` (generateMetadata and
 * the page). A failed read is logged with the error name only and throws
 * AboutReadError (the page's error state, HTTP 200 + noindex).
 *
 * Staff preview (decision 7B): only in Draft Mode, and only when the
 * request's Payload session is an Editor or Admin (checked on every
 * request), the latest version of this locale is read through
 * lib/cms/staff-preview.ts and `mode` is "preview" (also without the EN
 * checkbox; null without an H1). A Draft Mode cookie without a staff
 * session gets exactly the public result.
 */
export const getAboutPage = cache(async (locale: Locale): Promise<AboutPageResult | null> => {
  if (!isCmsEnabled()) return null;
  // Request APIs outside the try: Next's own errors must pass through.
  const { isEnabled } = await draftMode();
  const requestHeaders = isEnabled ? await headers() : null;
  try {
    const payload = await getPayload({ config });
    const staff = requestHeaders ? await staffFromHeaders(payload, requestHeaders) : null;
    if (staff) {
      const draft = await findDraftAbout(payload, locale, staff);
      const about = draft ? toAboutPage(draft, locale) : null;
      return about ? { mode: "preview", about, alternates: {} } : null;
    }
    const doc = await readVisibleAbout(locale);
    const about = doc ? toAboutPage(doc, locale) : null;
    if (!about) return null;
    const other = otherLocale(locale);
    const counterpart = await readVisibleAbout(other);
    const alternates = counterpart ? { [locale]: aboutPath(locale), [other]: aboutPath(other) } : {};
    return { mode: "public", about, alternates };
  } catch (error) {
    console.error("[about] CMS read failed:", readErrorLabel(error));
    throw new AboutReadError();
  }
});

/**
 * Path of this locale's About page when visitors can see it, else null
 * (M3-09 decision 5: the header and homepage links show only then). Never
 * throws: with the CMS off null; a failed read is logged with the error name
 * only and gives null, so a link never breaks the page around it.
 */
export const getAboutHref = cache(async (locale: Locale): Promise<string | null> => {
  if (!isCmsEnabled()) return null;
  try {
    return (await readVisibleAbout(locale)) ? aboutPath(locale) : null;
  } catch (error) {
    console.error("[about-link] CMS read failed:", readErrorLabel(error));
    return null;
  }
});

/**
 * Thrown by getLearningHubCatalog, getLearningResource,
 * getLearningHubSitemap and (M3-13) getPublicToolkitFileDownload when the
 * CMS read fails (M3-11/12). Fixed message
 * and no cause, as PublicationReadError.
 */
export class LearningHubReadError extends Error {
  constructor() {
    super("Learning Hub could not be loaded");
    this.name = "LearningHubReadError";
  }
}

/**
 * Every published resource of a public type in this locale, read
 * anonymously (lib/cms/learning-hub-query.ts); callers keep the visible ones
 * (isResourceVisible). One read per locale and request (React `cache`),
 * shared by the catalog, the menu link, the homepage block and the sitemap;
 * errors propagate to the caller, which logs the error name only.
 */
const readPublicResources = cache(async (locale: Locale): Promise<ResourceDoc[]> => {
  const payload = await getPayload({ config });
  return (await findPublicResources(payload, locale)) as ResourceDoc[];
});

/** The published `learning-hub` global in this locale, or null; one read per locale and request. */
const readLearningHubTexts = cache(async (locale: Locale): Promise<LearningHubDoc | null> => {
  const payload = await getPayload({ config });
  return (await findPublicLearningHub(payload, locale)) as LearningHubDoc | null;
});

function hasVisibleResource(docs: ResourceDoc[], locale: Locale): boolean {
  return docs.some((doc) => isResourceVisible(doc, locale));
}

export type LearningHubCatalogResult = {
  plan: CatalogPlan;
  /** Both catalog paths when both locales have a visible resource; else {} (no hreflang). Always {} when `empty`. */
  alternates: Partial<Record<Locale, string>>;
  /** No resource is visible in this locale: the page shows its empty state (`noindex`, not in the sitemap). */
  empty: boolean;
};

/**
 * The Learning Hub catalog `/{locale}/learning-hub` (M3-12, DECISIONS §2.16
 * decisions 10A, 13A; since M8-01 §2.27 the page exists while the CMS is on,
 * superseding decision 11A for the catalog): the plan of this locale's
 * visible resources and the published catalog texts; without a visible
 * resource the empty catalog (emptyCatalog) with `empty: true`. Null only
 * when the CMS is off. Read at request time, so a publish or unpublish
 * shows on the next request. Deduplicated per request by React `cache`
 * (generateMetadata and the page). A failed read is logged with the error
 * name only and throws LearningHubReadError (the page's error state, HTTP
 * 200 + noindex). No staff preview: videos and playlists are checked after
 * publishing (decision 12A).
 */
export const getLearningHubCatalog = cache(async (locale: Locale): Promise<LearningHubCatalogResult | null> => {
  if (!isCmsEnabled()) return null;
  try {
    const docs = await readPublicResources(locale);
    const texts = await readLearningHubTexts(locale);
    const plan = planCatalog(docs, locale, texts);
    if (!plan) return { plan: emptyCatalog(locale, texts), alternates: {}, empty: true };
    const other = otherLocale(locale);
    const both = hasVisibleResource(await readPublicResources(other), other);
    return { plan, alternates: both ? { [locale]: learningHubPath(locale), [other]: learningHubPath(other) } : {}, empty: false };
  } catch (error) {
    console.error("[learning-hub] CMS read failed:", readErrorLabel(error));
    throw new LearningHubReadError();
  }
});

export type LearningResourceResult = {
  mode: "public" | "preview";
  guide: GuidePage;
  /** Paths of this guide in both locales when visitors can see both; else {} (no hreflang). Always {} in preview. */
  alternates: Partial<Record<Locale, string>>;
};

/**
 * A guide's or (M3-13) a toolkit's detail page `/{locale}/learning-hub/{slug}`
 * (M3-12, decisions 6A, 7A, 13A; §2.17 decision 6A): the published guide or
 * toolkit of this locale with this slug when it is visible (a toolkit needs
 * a ready file with a label in this locale), or null (the page calls
 * notFound()). Videos and playlists have no detail page. Deduplicated per
 * request by React `cache`. A failed read is logged with the error name
 * only and throws LearningHubReadError.
 *
 * Staff preview (decision 12A): only in Draft Mode, and only when the
 * request's Payload session is an Editor or Admin (checked on every
 * request), the latest version of the guide or toolkit with this slug in
 * this locale is read through lib/cms/staff-preview.ts and `mode` is
 * "preview" (also without the EN checkbox; null without a title). A Draft
 * Mode cookie without a staff session gets exactly the public result.
 */
export const getLearningResource = cache(async (locale: Locale, slug: string): Promise<LearningResourceResult | null> => {
  if (!isCmsEnabled() || !SLUG_PATTERN.test(slug)) return null;
  // Request APIs outside the try: Next's own errors must pass through.
  const { isEnabled } = await draftMode();
  const requestHeaders = isEnabled ? await headers() : null;
  try {
    const payload = await getPayload({ config });
    const staff = requestHeaders ? await staffFromHeaders(payload, requestHeaders) : null;
    if (staff) {
      const draft = (await findDraftDetail(payload, locale, slug, staff)) as ResourceDoc | null;
      const guide = draft ? toGuidePage(draft, locale) : null;
      return guide ? { mode: "preview", guide, alternates: {} } : null;
    }
    const doc = (await findPublicDetail(payload, locale, slug)) as ResourceDoc | null;
    const guide = doc && isResourceVisible(doc, locale) ? toGuidePage(doc, locale) : null;
    if (!doc || !guide) return null;
    const other = otherLocale(locale);
    const counterpart = (await findPublicResource(payload, doc.id, other)) as ResourceDoc | null;
    const otherPath = counterpart && isResourceVisible(counterpart, other) ? resourcePath(other, counterpart.slug) : null;
    const alternates = otherPath ? { [locale]: resourcePath(locale, guide.slug) ?? "", [other]: otherPath } : {};
    return { mode: "public", guide, alternates };
  } catch (error) {
    console.error("[learning-resource] CMS read failed:", readErrorLabel(error));
    throw new LearningHubReadError();
  }
});

/**
 * Signed download URL of a toolkit file in a locale, or null (M3-13,
 * DECISIONS §2.16 decision 9, §2.17 decisions 2A–5A; route
 * app/api/learning-hub/files/[fileId]/download). Checks on the server, as
 * an anonymous visitor, on every request:
 * 1. the file is readable anonymously (ready, PUBLIC_TOOLKIT_FILE_READ) and
 *    is a ready PDF;
 * 2. the live version of a toolkit lists it (`draft: false`, published, a
 *    public type: a file only in a draft finds nothing and an unpublish
 *    applies at once), read in this locale without fallback;
 * 3. that toolkit is visible in this locale (isResourceVisible: title,
 *    summary, slug, active Topic, EN "Versi EN siap tayang", a ready file),
 *    and this file is one of its downloadable files there (toolkitFileItems:
 *    populated as ready, PDF, a label in this locale);
 * then signs a GET URL valid for 60 s that makes storage answer
 * `Content-Disposition: attachment` (lib/cms/publication-file-storage.ts).
 * Null for every denial. A failed read is logged with the error name only
 * and throws LearningHubReadError; a failed signing throws
 * FileStorageError. The URL is never logged. Not cached: every request runs
 * the checks.
 */
export async function getPublicToolkitFileDownload(fileId: number, locale: Locale): Promise<string | null> {
  if (!isCmsEnabled()) return null;
  let checked: StoredFile | null;
  try {
    const payload = await getPayload({ config });
    const found = await findPublicToolkitFile(payload, fileId);
    const file = found && found.status === "ready" && found.mimeType === "application/pdf" ? found : null;
    const toolkit = file ? ((await findLiveToolkitOfFile(payload, fileId, locale)) as ResourceDoc | null) : null;
    const listed =
      toolkit !== null && isResourceVisible(toolkit, locale) && toolkitFileItems(toolkit.files, locale).some((item) => item.id === fileId);
    checked = file && listed ? file : null;
  } catch (error) {
    console.error("[toolkit-download] CMS read failed:", readErrorLabel(error));
    throw new LearningHubReadError();
  }
  if (!checked) return null;
  try {
    return await signedFileUrl(checked);
  } catch (error) {
    console.error("[toolkit-download] signing failed:", readErrorLabel(error));
    throw new FileStorageError();
  }
}

export type HomeLearningHub = {
  /** `/{locale}/learning-hub`. */
  href: string;
  /** The published catalog H1 of the locale, else "Learning Hub". */
  title: string;
  /** The published catalog intro paragraphs of the locale ([] without). */
  intro: string[];
  /** Up to 3 newest resources visible in the locale, newest first. */
  cards: LearningCard[];
};

/**
 * The Learning Hub cards of a homepage ("Mulai dari sini" / "Start here";
 * decision 11A; `/en` since Owner 2026-12-17 request 5): up to three newest
 * resources visible in the locale and the link to `/{locale}/learning-hub`,
 * or null when that catalog does not exist (skeleton cards). Never throws:
 * with the CMS off null; a failed read is logged with the error name only
 * and gives null, so the homepage never breaks.
 */
export const getHomepageLearningHub = cache(async (locale: Locale = "id"): Promise<HomeLearningHub | null> => {
  if (!isCmsEnabled()) return null;
  try {
    const cards = newestCards(await readPublicResources(locale), locale);
    if (cards.length === 0) return null;
    const texts = catalogTexts(await readLearningHubTexts(locale));
    return { href: learningHubPath(locale), title: texts.title, intro: texts.intro, cards };
  } catch (error) {
    console.error("[home-learning-hub] CMS read failed:", readErrorLabel(error));
    return null;
  }
});

/**
 * The Learning Hub entries of the sitemap (decision 13A): the catalog of
 * each locale that exists, with the latest `updatedAt` of its visible
 * resources and published texts, and every visible guide with its
 * `updatedAt`; since M3-13 `guides` also lists visible toolkits (their
 * detail pages; no PDF URL). With the CMS off empty. A failed read is logged with the
 * error name only and throws LearningHubReadError.
 */
export const getLearningHubSitemap = cache(async (): Promise<LearningHubSitemap> => {
  const sitemap: LearningHubSitemap = { catalogs: [], guides: [] };
  if (!isCmsEnabled()) return sitemap;
  try {
    for (const locale of LOCALES) {
      const visible = (await readPublicResources(locale)).filter((doc) => isResourceVisible(doc, locale));
      if (visible.length === 0) continue;
      const texts = await readLearningHubTexts(locale);
      sitemap.catalogs.push({ locale, lastModified: latestTimestamp([...visible.map((doc) => doc.updatedAt), texts?.updatedAt]) });
      for (const doc of visible) {
        if ((doc.type !== "guide" && doc.type !== "toolkit") || typeof doc.slug !== "string") continue;
        sitemap.guides.push({ locale, slug: doc.slug, lastModified: typeof doc.updatedAt === "string" ? doc.updatedAt : null });
      }
    }
    return sitemap;
  } catch (error) {
    console.error("[sitemap] CMS read failed:", readErrorLabel(error));
    throw new LearningHubReadError();
  }
});

export type PublicAboutLocale = { locale: Locale; updatedAt: string | null };

/**
 * The locales whose About page visitors can see, with the global's
 * `updatedAt` (sitemap, M3-09 decision 8). With the CMS off []. A failed
 * read is logged with the error name only and throws AboutReadError.
 */
export const getPublicAboutLocales = cache(async (): Promise<PublicAboutLocale[]> => {
  if (!isCmsEnabled()) return [];
  try {
    const visible: PublicAboutLocale[] = [];
    for (const locale of LOCALES) {
      const doc = await readVisibleAbout(locale);
      if (doc) visible.push({ locale, updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : null });
    }
    return visible;
  } catch (error) {
    console.error("[sitemap] CMS read failed:", readErrorLabel(error));
    throw new AboutReadError();
  }
});

/**
 * Thrown by getEventsIndex, getEvent and getEventsSitemap when the CMS read
 * fails (M8-02). Fixed message and no cause, as PublicationReadError.
 */
export class EventReadError extends Error {
  constructor() {
    super("Events could not be loaded");
    this.name = "EventReadError";
  }
}

/**
 * Every published event in this locale, read anonymously
 * (lib/cms/events-query.ts); callers keep the visible ones
 * (isEventVisible). One read per locale and request (React `cache`), shared
 * by the index and the sitemap; errors propagate to the caller, which logs
 * the error name only.
 */
const readPublicEvents = cache(async (locale: Locale): Promise<EventDoc[]> => {
  const payload = await getPayload({ config });
  return (await findPublicEvents(payload, locale)) as EventDoc[];
});

export type EventsIndexResult = {
  /** Visible events whose end (else start) is not past, soonest first. */
  upcoming: EventCard[];
  /** Visible past events, newest first (the page hides the section while empty). */
  past: EventCard[];
  /** "Coming Soon" cards after the upcoming ones, up to four cards in all (comingSoonCount). */
  comingSoon: number;
  /** Both index paths: the page exists in both locales while the CMS is on. */
  alternates: Partial<Record<Locale, string>>;
};

/**
 * The events index `/{locale}/events` (M8-02, DECISIONS §2.27; Owner
 * answers 4, 11, 19): this locale's visible events split into upcoming and
 * past at request time, and the number of "Coming Soon" cards. The page
 * exists while the CMS is on, also without any event (four "Coming Soon"
 * cards); null only when the CMS is off. Read at request time, so a
 * publish or unpublish shows on the next request. Deduplicated per request
 * by React `cache` (generateMetadata and the page). A failed read is logged
 * with the error name only and throws EventReadError (the page's error
 * state, HTTP 200 + noindex). No staff preview (known limit).
 */
export const getEventsIndex = cache(async (locale: Locale): Promise<EventsIndexResult | null> => {
  if (!isCmsEnabled()) return null;
  try {
    const docs = await readPublicEvents(locale);
    const { upcoming, past } = splitEvents(docs, locale, Date.now());
    const other = otherLocale(locale);
    return {
      upcoming,
      past,
      comingSoon: comingSoonCount(upcoming.length),
      alternates: { [locale]: eventsPath(locale), [other]: eventsPath(other) },
    };
  } catch (error) {
    console.error("[events] CMS read failed:", readErrorLabel(error));
    throw new EventReadError();
  }
});

export type EventResult = {
  event: EventPage;
  /** Paths of this event in both locales when visitors can see both; else {} (no hreflang; the switcher goes to the other index). */
  alternates: Partial<Record<Locale, string>>;
};

/**
 * An event page `/{locale}/events/{slug}` (M8-02; Owner answers 10–12, 19,
 * 20): the published event of this locale with this slug when it is
 * visible, as it renders now (upcoming or past, registration link only
 * while upcoming), or null (the page calls notFound()). The counterpart in
 * the other locale (same record) is read anonymously for the language
 * switcher and hreflang. Deduplicated per request by React `cache`. A
 * failed read is logged with the error name only and throws
 * EventReadError. No staff preview (known limit).
 */
export const getEvent = cache(async (locale: Locale, slug: string): Promise<EventResult | null> => {
  if (!isCmsEnabled() || !SLUG_PATTERN.test(slug)) return null;
  try {
    const payload = await getPayload({ config });
    const doc = (await findPublicEvent(payload, locale, slug)) as EventDoc | null;
    if (!doc || !isEventVisible(doc, locale)) return null;
    const event = toEventPage(doc, locale, Date.now());
    const other = otherLocale(locale);
    const counterpart = (await findPublicEventById(payload, doc.id, other)) as EventDoc | null;
    const otherPath = counterpart && isEventVisible(counterpart, other) ? eventPath(other, counterpart.slug as string) : null;
    return { event, alternates: otherPath ? { [locale]: event.href, [other]: otherPath } : {} };
  } catch (error) {
    console.error("[event] CMS read failed:", readErrorLabel(error));
    throw new EventReadError();
  }
});

/**
 * The events entries of the sitemap (M8-02): the index of both locales
 * (with the latest `updatedAt` of its visible events, or none) and every
 * visible event page with its `updatedAt`, past events included. With the
 * CMS off empty. A failed read is logged with the error name only and
 * throws EventReadError.
 */
export const getEventsSitemap = cache(async (): Promise<EventsSitemap> => {
  const sitemap: EventsSitemap = { indexes: [], events: [] };
  if (!isCmsEnabled()) return sitemap;
  try {
    for (const locale of LOCALES) {
      const visible = (await readPublicEvents(locale)).filter((doc) => isEventVisible(doc, locale));
      sitemap.indexes.push({ locale, lastModified: latestTimestamp(visible.map((doc) => doc.updatedAt)) });
      for (const doc of visible) {
        sitemap.events.push({ locale, slug: doc.slug as string, lastModified: typeof doc.updatedAt === "string" ? doc.updatedAt : null });
      }
    }
    return sitemap;
  } catch (error) {
    console.error("[sitemap] CMS read failed:", readErrorLabel(error));
    throw new EventReadError();
  }
});

/**
 * Thrown by getJoinIndex, getOpportunity, getOpportunityForApplication and
 * getJoinSitemap when the CMS read fails (M8-03). Fixed message and no
 * cause, as PublicationReadError.
 */
export class JoinReadError extends Error {
  constructor() {
    super("Join opportunities could not be loaded");
    this.name = "JoinReadError";
  }
}

/**
 * Every published opportunity in this locale, read anonymously
 * (lib/cms/join-query.ts); callers keep the visible ones
 * (isOpportunityVisible). One read per locale and request (React `cache`),
 * shared by the index and the sitemap; errors propagate to the caller,
 * which logs the error name only.
 */
const readPublicOpportunities = cache(async (locale: Locale): Promise<OpportunityDoc[]> => {
  const payload = await getPayload({ config });
  return (await findPublicOpportunities(payload, locale)) as OpportunityDoc[];
});

export type JoinIndexResult = {
  /** Visible opportunities in display order (`sortOrder`, then newest); empty: the page shows "Belum ada posisi yang dibuka." */
  cards: OpportunityCard[];
  /** Both index paths: the page exists in both locales while the CMS is on. */
  alternates: Partial<Record<Locale, string>>;
};

/**
 * The Join index `/{locale}/join` (M8-03, DECISIONS §2.27; Owner answers
 * 4, 19, 20): this locale's visible opportunities as cards. The page exists
 * while the CMS is on, also without any opportunity; null only when the
 * CMS is off. Read at request time, so a publish or unpublish shows on the
 * next request. Deduplicated per request by React `cache`. A failed read is
 * logged with the error name only and throws JoinReadError (the page's
 * error state). No staff preview (known limit).
 */
export const getJoinIndex = cache(async (locale: Locale): Promise<JoinIndexResult | null> => {
  if (!isCmsEnabled()) return null;
  try {
    const cards = opportunityCards(await readPublicOpportunities(locale), locale);
    const other = otherLocale(locale);
    return { cards, alternates: { [locale]: joinPath(locale), [other]: joinPath(other) } };
  } catch (error) {
    console.error("[join] CMS read failed:", readErrorLabel(error));
    throw new JoinReadError();
  }
});

export type OpportunityResult = {
  opportunity: OpportunityPage;
  /** Apply paths of this opportunity in both locales when visitors can see both; else {} (the switcher goes to the other index). */
  alternates: Partial<Record<Locale, string>>;
};

/**
 * The opportunity of an apply page `/{locale}/join/{slug}/apply` (M8-03;
 * Owner answers 19, 20): the published opportunity of this locale with this
 * slug when it is visible, with its sections, or null (the page calls
 * notFound()). The counterpart in the other locale (same record) is read
 * anonymously for the language switcher. Deduplicated per request by React
 * `cache`. A failed read is logged with the error name only and throws
 * JoinReadError.
 */
export const getOpportunity = cache(async (locale: Locale, slug: string): Promise<OpportunityResult | null> => {
  if (!isCmsEnabled() || !SLUG_PATTERN.test(slug)) return null;
  try {
    const payload = await getPayload({ config });
    const doc = (await findPublicOpportunity(payload, locale, slug)) as OpportunityDoc | null;
    if (!doc || !isOpportunityVisible(doc, locale)) return null;
    const opportunity = toOpportunityPage(doc, locale);
    const other = otherLocale(locale);
    const counterpart = (await findPublicOpportunityById(payload, doc.id, other)) as OpportunityDoc | null;
    const otherPath = counterpart && isOpportunityVisible(counterpart, other) ? applyPath(other, counterpart.slug as string) : null;
    return { opportunity, alternates: otherPath ? { [locale]: opportunity.applyHref, [other]: otherPath } : {} };
  } catch (error) {
    console.error("[join] CMS read failed:", readErrorLabel(error));
    throw new JoinReadError();
  }
});

/**
 * The opportunity a submitted form names (form endpoint
 * `POST /api/join/applications`, M8-03): its id and this locale's slug when
 * visitors can see it in this locale now (published, required texts, EN
 * box), else null: a draft, unpublished, other-language-only or unknown
 * position takes no application. Read anonymously on every request (no
 * cache). A failed read is logged with the error name only and throws
 * JoinReadError.
 */
export async function getOpportunityForApplication(locale: Locale, id: number): Promise<{ id: number; slug: string } | null> {
  if (!isCmsEnabled()) return null;
  try {
    const payload = await getPayload({ config });
    const doc = (await findPublicOpportunityById(payload, id, locale)) as OpportunityDoc | null;
    return doc && isOpportunityVisible(doc, locale) ? { id: doc.id, slug: doc.slug as string } : null;
  } catch (error) {
    console.error("[join-application] CMS read failed:", readErrorLabel(error));
    throw new JoinReadError();
  }
}

/**
 * Whether the application form is open (M8-03; Owner answer 18): the
 * "Form lamaran dibuka" box of the `join-settings` global, read
 * anonymously on every call (no cache: an Admin's change applies to the
 * next request). Fails closed: with the CMS off, an unchecked box or any
 * read failure the answer is false; a failure is logged with the error
 * name only. Never throws.
 */
export async function getApplicationsOpen(): Promise<boolean> {
  if (!isCmsEnabled()) return false;
  try {
    const payload = await getPayload({ config });
    return await findApplicationsOpen(payload);
  } catch (error) {
    console.error("[join-settings] CMS read failed:", readErrorLabel(error));
    return false;
  }
}

/**
 * The Join entries of the sitemap (M8-03): the index of both locales, with
 * the latest `updatedAt` of its visible opportunities, or none. The apply
 * pages are `noindex` and never listed. With the CMS off empty. A failed
 * read is logged with the error name only and throws JoinReadError.
 */
export const getJoinSitemap = cache(async (): Promise<JoinSitemap> => {
  const sitemap: JoinSitemap = { indexes: [] };
  if (!isCmsEnabled()) return sitemap;
  try {
    for (const locale of LOCALES) {
      const visible = (await readPublicOpportunities(locale)).filter((doc) => isOpportunityVisible(doc, locale));
      sitemap.indexes.push({ locale, lastModified: latestTimestamp(visible.map((doc) => doc.updatedAt)) });
    }
    return sitemap;
  } catch (error) {
    console.error("[sitemap] CMS read failed:", readErrorLabel(error));
    throw new JoinReadError();
  }
});
