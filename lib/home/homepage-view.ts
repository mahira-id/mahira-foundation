import { coverOf, type MediaRelation, type PublicationCoverImage } from "@/lib/publications/cover";
import { formatPublicationDate as formatLocaleDate, publicationYear } from "@/lib/publications/dates";
import type { Locale } from "@/lib/i18n/locales";
import type { Publication } from "@/payload/payload-types";

/**
 * Homepage view model (M3-04, DECISIONS §2.7; tabs by Publication Type since
 * M8-01, §2.27 answer 7). Pure: no I/O, no Payload import at runtime.
 * lib/cms/public-content.ts reads the CMS and maps the documents through
 * these functions and lib/home/homepage-tabs.ts; components/home/homepage.tsx
 * renders the plan on `/` (Indonesian) and `/en` (English, Owner 2026-12-17
 * request 5).
 */

/** Rows per Publication Type tab (answer 7). */
export const HOME_TAB_LIMIT = 5;

export type HomePublication = {
  slug: string;
  title: string;
  summary: string;
  typeName: string | null;
  topicName: string | null;
  authorNames: string;
  accessLevel: Publication["accessLevel"];
  publishedAt: string | null;
  dateLabel: string | null;
  year: string | null;
  /** An uploaded image cover, or null for the branded placeholder (answer 6). */
  cover: PublicationCoverImage | null;
};


/** One Publication Type tab: the type's slug (for `?type=`), its Indonesian name, up to HOME_TAB_LIMIT rows in index order. */
export type HomeTab = { slug: string; name: string; items: HomePublication[] };

export type HomepageData =
  | { status: "off" }
  | { status: "error" }
  /** `publications`: the lead only ([] or [lead]). */
  | { status: "ok"; publications: HomePublication[]; tabs: HomeTab[] };

export type HomepagePlan = {
  notice: "empty" | "error" | null;
  lead: HomePublication | null;
  tabs: HomeTab[];
};

/** A relation as the Local API returns it: an id when not populated, else the (selected) document. */
type NamedRelation = number | { name?: string | null } | null | undefined;
type AuthorRelation = number | { displayName?: string | null } | null | undefined;

/** The publication fields the homepage query selects (lib/cms/homepage-query.ts). */
export type HomePublicationDoc = {
  slug: string;
  title: string;
  summary?: string | null;
  accessLevel: Publication["accessLevel"];
  publicationType?: NamedRelation;
  topics?: NamedRelation[] | null;
  authors?: AuthorRelation[] | null;
  coverImage?: MediaRelation;
  publishedAt?: string | null;
  createdAt?: string | null;
};


// P9 A: "28 Okt 2026", in WIB (dates from the admin are stored in UTC).
// The `/` default; `/en` passes its locale to toHomePublication (lib/publications/dates.ts).
export function formatPublicationDate(iso: string): string {
  return formatLocaleDate(iso, "id");
}

export { publicationYear };

function nonEmpty(value: string | null | undefined): string | null {
  return value && value.trim() ? value : null;
}

function relationName(value: NamedRelation): string | null {
  if (!value || typeof value === "number") return null;
  return nonEmpty(value.name);
}

function authorName(value: AuthorRelation): string | null {
  if (!value || typeof value === "number") return null;
  return nonEmpty(value.displayName);
}

/**
 * Type and topic labels show even when the term is inactive (P10 A); the
 * primary topic is topics[0] (DEC-003). Without publishedAt no date is shown:
 * createdAt is not a publication date (P4b (i)).
 */
export function toHomePublication(doc: HomePublicationDoc, locale: Locale = "id"): HomePublication {
  const publishedAt = nonEmpty(doc.publishedAt);
  return {
    slug: doc.slug,
    title: doc.title,
    summary: doc.summary ?? "",
    typeName: relationName(doc.publicationType),
    topicName: relationName(doc.topics?.[0]),
    authorNames: (doc.authors ?? [])
      .map(authorName)
      .filter((name): name is string => name !== null)
      .join(", "),
    accessLevel: doc.accessLevel,
    publishedAt,
    dateLabel: publishedAt ? formatLocaleDate(publishedAt, locale) : null,
    year: publishedAt ? publicationYear(publishedAt) : null,
    cover: coverOf(doc.coverImage),
  };
}

/**
 * Blocks of `/` per state (P1 A, P3 A; M8-01): the lead (the hero cover) and
 * the Publication Type tabs; the lead also stays listed in its tab. "empty"
 * when there is no publication at all.
 */
export function planHomepage(data: HomepageData): HomepagePlan {
  if (data.status === "off") return { notice: "empty", lead: null, tabs: [] };
  if (data.status === "error") return { notice: "error", lead: null, tabs: [] };
  const lead = data.publications[0] ?? null;
  if (!lead && data.tabs.length === 0) return { notice: "empty", lead: null, tabs: [] };
  return { notice: null, lead, tabs: data.tabs };
}

/** Server log label of a failed read (P3 A): the error name only, never its message (host, user, URI). */
export function readErrorLabel(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}
