import { paragraphs, text, toStructuredSections, type SectionDoc, type StructuredSection, type Text } from "@/lib/content/structured-sections";
import type { Locale } from "@/lib/i18n/locales";
import type { FieldKey } from "@/lib/join/application-input";
import { SLUG_PATTERN } from "@/payload/fields/slug";

/**
 * Join view model (M8-03, DECISIONS §2.27; Owner answers 13, 19, 20).
 * Pure: no I/O, no Payload import at runtime. lib/cms/public-content.ts
 * reads the `opportunities` collection anonymously (published only, one
 * locale, no fallback) and maps it here; the pages under app/[locale]/join
 * render the result, and the form endpoint `POST /api/join/applications`
 * builds its 303 targets with joinPath and applyStatusHref.
 *
 * - An opportunity shows in a locale only when isOpportunityVisible:
 *   published, that locale's title, summary and a valid slug; EN also
 *   "Versi EN siap tayang" (DEC-004 hybrid, no fallback).
 * - Order: `sortOrder` ascending (records without one last), then the
 *   newest record first.
 * - There is no detail page: each card links to the apply page
 *   `/{locale}/join/{slug}/apply`.
 */

/** An `opportunities` record as one locale's Local API read returns it (OPPORTUNITY_SELECT; sections on the apply page only). */
export type OpportunityDoc = {
  id: number;
  title?: Text;
  slug?: Text;
  summary?: Text;
  sections?: SectionDoc[] | null;
  location?: Text;
  sortOrder?: number | null;
  enReady?: boolean | null;
  _status?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type OpportunityCard = {
  id: number;
  slug: string;
  title: string;
  /** The summary as one line (paragraphs joined by a space). */
  summary: string;
  location: string | null;
  /** `/{locale}/join/{slug}/apply`. */
  applyHref: string;
};

export type OpportunityPage = OpportunityCard & {
  locale: Locale;
  /** The summary as paragraphs; `summary` (one line) is the meta description. */
  intro: string[];
  sections: StructuredSection[];
};

/** Join entries of /sitemap.xml: the index of both locales (the apply pages are `noindex` and never listed). */
export type JoinSitemap = { indexes: { locale: Locale; lastModified: string | null }[] };

/**
 * Statuses the endpoint sends back to the apply page (`?status=`): `sent`
 * (the confirmation; also for a filled honeypot), `closed` (the CMS switch
 * is off), `invalid` (with `fields=`), `error` (the save failed).
 */
export const APPLY_STATUSES = ["sent", "closed", "invalid", "error"] as const;
export type ApplyStatus = (typeof APPLY_STATUSES)[number];

/** Public path of the Join index of a locale (answer 19). */
export function joinPath(locale: Locale): string {
  return `/${locale}/join`;
}

/** Public path of the apply page of an opportunity (answer 19). */
export function applyPath(locale: Locale, slug: string): string {
  return `/${locale}/join/${slug}/apply`;
}

/**
 * The apply page with a status, e.g. `/id/join/magang/apply?status=invalid&fields=email,cv`.
 * Built from server data only: the slug of the opportunity record and known
 * field keys.
 */
export function applyStatusHref(locale: Locale, slug: string, status: ApplyStatus, fields: readonly FieldKey[] = []): string {
  const query = status === "invalid" && fields.length > 0 ? `?status=${status}&fields=${fields.join(",")}` : `?status=${status}`;
  return `${applyPath(locale, slug)}${query}`;
}

/** The status of an apply page query value, or null (unknown values are ignored). */
export function readApplyStatus(value: unknown): ApplyStatus | null {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && (APPLY_STATUSES as readonly string[]).includes(first) ? (first as ApplyStatus) : null;
}

function isSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG_PATTERN.test(value);
}

/** Whether visitors see this opportunity in this locale (see the module comment). */
export function isOpportunityVisible(doc: OpportunityDoc | null | undefined, locale: Locale): boolean {
  if (!doc || doc._status !== "published") return false;
  if (!text(doc.title) || !text(doc.summary) || !isSlug(doc.slug)) return false;
  return locale === "id" || doc.enReady === true;
}

function created(doc: OpportunityDoc): number {
  const time = typeof doc.createdAt === "string" ? Date.parse(doc.createdAt) : Number.NaN;
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

function order(doc: OpportunityDoc): number {
  return typeof doc.sortOrder === "number" && Number.isFinite(doc.sortOrder) ? doc.sortOrder : Number.POSITIVE_INFINITY;
}

/** `sortOrder` ascending (records without one last), then newest first, then the higher id. */
export function sortOpportunities<T extends OpportunityDoc>(docs: T[]): T[] {
  return [...docs].sort((a, b) => {
    const byOrder = order(a) - order(b);
    if (byOrder !== 0 && !Number.isNaN(byOrder)) return byOrder;
    return created(b) - created(a) || b.id - a.id;
  });
}

/** A visible opportunity as a card (call after isOpportunityVisible). */
export function toOpportunityCard(doc: OpportunityDoc, locale: Locale): OpportunityCard {
  const slug = doc.slug as string;
  return {
    id: doc.id,
    slug,
    title: text(doc.title) ?? "",
    summary: paragraphs(doc.summary).join(" "),
    location: text(doc.location),
    applyHref: applyPath(locale, slug),
  };
}

/** A visible opportunity as its apply page shows it (call after isOpportunityVisible). */
export function toOpportunityPage(doc: OpportunityDoc, locale: Locale): OpportunityPage {
  return {
    ...toOpportunityCard(doc, locale),
    locale,
    intro: paragraphs(doc.summary),
    sections: toStructuredSections(doc.sections, null).sections,
  };
}

/** The visible opportunities of a locale as cards, in display order. */
export function opportunityCards(docs: OpportunityDoc[], locale: Locale): OpportunityCard[] {
  return sortOpportunities(docs.filter((doc) => isOpportunityVisible(doc, locale))).map((doc) => toOpportunityCard(doc, locale));
}
