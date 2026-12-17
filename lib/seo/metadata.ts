import type { Metadata, MetadataRoute } from "next";

import { aboutPath, type AboutPage } from "@/lib/about/about-view";
import type { SitemapPublication } from "@/lib/cms/sitemap-query";
import { eventPath, eventsPath, type EventPage, type EventsSitemap } from "@/lib/events/event-view";
import { homePath, LOCALES, otherLocale, type Locale } from "@/lib/i18n/locales";
import { joinPath, type JoinSitemap } from "@/lib/join/opportunity-view";
import { learningHubPath, resourcePath, type CatalogPlan, type GuidePage, type LearningHubSitemap } from "@/lib/learning-hub/catalog-view";
import { PRIVACY_LAST_UPDATED, privacyPath } from "@/lib/privacy/privacy-content";
import type { PublicationDetail } from "@/lib/publications/detail-view";
import { indexHref, parsePage, type IndexQuery } from "@/lib/publications/index-params";
import { indexNoindex, type IndexState } from "@/lib/publications/index-view";
import { HOME_TEXT, OG_IMAGE_SIZE, OG_LOCALE, SITE_NAME, SITE_URL } from "@/lib/seo/site";

/**
 * SEO metadata of the public pages (M3-07, DEC-021, DECISIONS §2.13). Pure:
 * no I/O; the pages pass what the public read layer already returned
 * (published + public records of the route locale only), so nothing here can
 * name a draft, a `registered`/`subscriber` record or another locale's text.
 *
 * URLs are paths; `metadataBase` (https://mahira.id, both root layouts) makes
 * them absolute. Rules (Owner M3-07 decisions 2, 3, 5, 6):
 * - a self-referencing canonical on every indexable page; page 1 of the index
 *   has no `?page`; a URL with `q`, a filter or an invalid/failed state is
 *   `noindex, follow` and has no canonical and no hreflang;
 * - hreflang: index page 1 `id` ↔ `en`; a detail page only when the other
 *   locale's record of its Translation Group is published + public; no
 *   x-default, except on the homepages `/` ↔ `/en` (x-default `/`, Owner
 *   2026-12-17 request 5);
 * - Open Graph + Twitter on every page: title, description, URL, locale,
 *   `article` on a detail page; image = the cover, else the generated
 *   typographic image of `/og/...`;
 * - no JSON-LD.
 */

type OgImage = { url: string; width: number; height: number; alt: string };

type Social = {
  type: "website" | "article";
  locale: Locale;
  title: string;
  description?: string;
  url: string;
  image: OgImage;
};

function social({ type, locale, title, description, url, image }: Social): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: { type, locale: OG_LOCALE[locale], siteName: SITE_NAME, url, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [{ url: image.url, alt: image.alt }] },
  };
}

function generatedImage(path: string, alt: string): OgImage {
  return { url: path, ...OG_IMAGE_SIZE, alt };
}

/**
 * hreflang of the homepages (Owner 2026-12-17 request 5): `/` (id) ↔ `/en`
 * (en), x-default `/`. The only x-default of the site: the other pages keep
 * none (decision 3).
 */
export function homeLanguages(): Record<Locale | "x-default", string> {
  return { id: homePath("id"), en: homePath("en"), "x-default": homePath("id") };
}

/**
 * A homepage: `/` (Indonesian) or `/en` (English). Self canonical, the
 * hreflang pair with x-default, Open Graph `website` with the homepage image
 * of the locale (`/og/site` or `/og/site/en`). The `<title>` is the layout
 * default (HOME_TEXT), so it is not set here.
 */
export function homeMetadata(locale: Locale = "id"): Metadata {
  const canonical = homePath(locale);
  return {
    alternates: { canonical, languages: homeLanguages() },
    ...social({
      type: "website",
      locale,
      title: HOME_TEXT[locale].title,
      description: HOME_TEXT[locale].description,
      url: canonical,
      image: generatedImage(locale === "en" ? "/og/site/en" : "/og/site", SITE_NAME),
    }),
  };
}

export const NOINDEX_FOLLOW = { index: false, follow: true } as const;

/** hreflang of index page 1: both locales. */
function indexLanguages(): Record<Locale, string> {
  return Object.fromEntries(LOCALES.map((locale) => [locale, indexHref(locale, {}, 1)])) as Record<Locale, string>;
}

/**
 * One URL of the publication index. `state` is the plan state, or "error"
 * for a failed read. `title` and `description` are the dictionary texts of
 * the locale.
 */
export function indexMetadata(
  locale: Locale,
  text: { title: string; description: string },
  query: IndexQuery,
  state: IndexState | "error",
): Metadata {
  const base = indexHref(locale, {}, 1);
  const ogTitle = `${text.title} — ${SITE_NAME}`;
  const image = generatedImage(`/og/${locale}/publications`, ogTitle);
  const common = { title: text.title, description: text.description };
  if (indexNoindex(query, state)) {
    return {
      ...common,
      robots: NOINDEX_FOLLOW,
      ...social({ type: "website", locale, title: ogTitle, description: text.description, url: base, image }),
    };
  }
  // Indexable: no filter, a valid page (indexNoindex covers page-not-found).
  const page = parsePage(query.page) ?? 1;
  const canonical = indexHref(locale, {}, page);
  return {
    ...common,
    alternates: page === 1 ? { canonical, languages: indexLanguages() } : { canonical },
    ...social({ type: "website", locale, title: ogTitle, description: text.description, url: canonical, image }),
  };
}

/**
 * A public detail page (mode "public"). `alternates` are the paths of the
 * published + public records of the Translation Group ({} without a
 * counterpart, lib/publications/alternates.ts).
 */
export function detailMetadata(publication: PublicationDetail, alternates: Partial<Record<Locale, string>>): Metadata {
  const { locale, slug, title, cover } = publication;
  const description = publication.description || undefined;
  const canonical = `/${locale}/publications/${slug}`;
  const counterpart = alternates[otherLocale(locale)];
  const image: OgImage = cover
    ? { url: cover.url, width: cover.width, height: cover.height, alt: cover.alt || title }
    : generatedImage(`/og/${locale}/publications/${slug}`, title);
  return {
    title,
    description,
    alternates: counterpart
      ? { canonical, languages: { [locale]: canonical, [otherLocale(locale)]: counterpart } }
      : { canonical },
    ...social({ type: "article", locale, title, description, url: canonical, image }),
  };
}

/**
 * The public About page (M3-09, DECISIONS §2.15 decision 8): `<title>` =
 * the SEO title as is (no site-name template; the field is the full title),
 * the meta description, a self canonical `/{locale}/about`, hreflang only
 * when both locales' pages exist (`alternates` from getAboutPage, {}
 * otherwise), Open Graph `website` with the generated site image `/og/site`.
 */
export function aboutMetadata(about: AboutPage, alternates: Partial<Record<Locale, string>>): Metadata {
  const { locale } = about;
  const title = about.seoTitle ?? about.title;
  const description = about.seoDescription ?? undefined;
  const canonical = aboutPath(locale);
  const counterpart = alternates[otherLocale(locale)];
  return {
    title: { absolute: title },
    description,
    alternates: counterpart
      ? { canonical, languages: { [locale]: canonical, [otherLocale(locale)]: counterpart } }
      : { canonical },
    ...social({ type: "website", locale, title, description, url: canonical, image: generatedImage("/og/site", SITE_NAME) }),
  };
}

/**
 * The Learning Hub catalog (M3-12, DECISIONS §2.16 decision 13A):
 * `<title>` = the global's SEO title as is, else the H1 with the site-name
 * template; the meta description (global, else the first intro paragraph);
 * a self canonical `/{locale}/learning-hub`; hreflang only when both
 * locales' catalogs exist (`alternates` from getLearningHubCatalog, {}
 * otherwise); Open Graph `website` with the generated site image `/og/site`.
 * No JSON-LD (no `VideoObject`, consistent with PUB-OQ-39). The empty
 * catalog (no card, emptyCatalog; M8-01, §2.27) is `noindex, follow`
 * without canonical and hreflang, like the noindex index URLs.
 */
export function learningHubMetadata(plan: CatalogPlan, alternates: Partial<Record<Locale, string>>): Metadata {
  const { locale } = plan;
  const canonical = learningHubPath(locale);
  const counterpart = alternates[otherLocale(locale)];
  const description = plan.seoDescription ?? undefined;
  const ogTitle = plan.seoTitle ?? `${plan.title} — ${SITE_NAME}`;
  const og = social({ type: "website", locale, title: ogTitle, description, url: canonical, image: generatedImage("/og/site", SITE_NAME) });
  const title = plan.seoTitle ? { absolute: plan.seoTitle } : plan.title;
  if (plan.cardCount === 0) return { title, description, robots: NOINDEX_FOLLOW, ...og };
  return {
    title,
    description,
    alternates: counterpart
      ? { canonical, languages: { [locale]: canonical, [otherLocale(locale)]: counterpart } }
      : { canonical },
    ...og,
  };
}

/**
 * A public guide page (M3-12, decision 13A): `<title>` = the guide title
 * with the site-name template, the summary as description, a self canonical
 * `/{locale}/learning-hub/{slug}`, hreflang only when visitors can see the
 * guide in both locales, Open Graph `article` with `/og/site`. No JSON-LD.
 */
export function guideMetadata(guide: GuidePage, alternates: Partial<Record<Locale, string>>): Metadata {
  const { locale, title } = guide;
  const canonical = resourcePath(locale, guide.slug) ?? learningHubPath(locale);
  const counterpart = alternates[otherLocale(locale)];
  const description = guide.description || undefined;
  return {
    title,
    description,
    alternates: counterpart
      ? { canonical, languages: { [locale]: canonical, [otherLocale(locale)]: counterpart } }
      : { canonical },
    ...social({ type: "article", locale, title, description, url: canonical, image: generatedImage("/og/site", SITE_NAME) }),
  };
}

/**
 * The events index (M8-02, DECISIONS §2.27 answers 4, 19): `<title>` and
 * description from the dictionary, a self canonical `/{locale}/events`,
 * hreflang for both locales (the index always exists in both while the CMS
 * is on, also without an event), Open Graph `website` with `/og/site`.
 */
export function eventsIndexMetadata(locale: Locale, text: { title: string; description: string }): Metadata {
  const canonical = eventsPath(locale);
  const ogTitle = `${text.title} — ${SITE_NAME}`;
  return {
    title: text.title,
    description: text.description,
    alternates: { canonical, languages: Object.fromEntries(LOCALES.map((code) => [code, eventsPath(code)])) },
    ...social({ type: "website", locale, title: ogTitle, description: text.description, url: canonical, image: generatedImage("/og/site", SITE_NAME) }),
  };
}

/**
 * The Join index (M8-03, DECISIONS §2.27 answers 4, 19): `<title>` and
 * description from the dictionary, a self canonical `/{locale}/join`,
 * hreflang for both locales (the index exists in both while the CMS is on,
 * also without a position), Open Graph `website` with `/og/site`. The apply
 * pages are `noindex` and carry no canonical, hreflang or Open Graph.
 */
export function joinIndexMetadata(locale: Locale, text: { title: string; description: string }): Metadata {
  const canonical = joinPath(locale);
  const ogTitle = `${text.title} — ${SITE_NAME}`;
  return {
    title: text.title,
    description: text.description,
    alternates: { canonical, languages: Object.fromEntries(LOCALES.map((code) => [code, joinPath(code)])) },
    ...social({ type: "website", locale, title: ogTitle, description: text.description, url: canonical, image: generatedImage("/og/site", SITE_NAME) }),
  };
}

/**
 * A public event page (M8-02): `<title>` = the event title with the
 * site-name template, the summary as description, a self canonical
 * `/{locale}/events/{slug}`, hreflang only when visitors can see the event
 * in both locales (`alternates` from getEvent, {} otherwise), Open Graph
 * `article` with the uploaded image, else `/og/site`. No JSON-LD.
 */
export function eventMetadata(event: EventPage, alternates: Partial<Record<Locale, string>>): Metadata {
  const { locale, title } = event;
  const canonical = eventPath(locale, event.slug);
  const counterpart = alternates[otherLocale(locale)];
  const description = event.summary || undefined;
  const image: OgImage = event.image
    ? { url: event.image.url, width: event.image.width, height: event.image.height, alt: event.image.alt || title }
    : generatedImage("/og/site", SITE_NAME);
  return {
    title,
    description,
    alternates: counterpart
      ? { canonical, languages: { [locale]: canonical, [otherLocale(locale)]: counterpart } }
      : { canonical },
    ...social({ type: "article", locale, title, description, url: canonical, image }),
  };
}

/**
 * Entries of /sitemap.xml. `publications` null = CMS off: only the
 * homepages `/` and `/en`. Otherwise both homepages, both indexes, the About page of every
 * locale where it exists (M3-09 decision 8, with the global's `updatedAt`),
 * every published + public detail page with its `updatedAt` (Owner M3-07
 * decision 4) and, since M3-12 (DECISIONS §2.16 decision 13A), the Learning
 * Hub catalog of every locale where it exists and every visible guide and,
 * since M3-13 (§2.17 decision 7A), every visible toolkit (never a PDF file)
 * and, since M8-02 (DECISIONS §2.27), the events index of both locales and
 * every visible event page.
 */
export function sitemapEntries(
  publications: SitemapPublication[] | null,
  aboutLocales: { locale: Locale; updatedAt: string | null }[] = [],
  learningHub: LearningHubSitemap = { catalogs: [], guides: [] },
  events: EventsSitemap = { indexes: [], events: [] },
  join: JoinSitemap = { indexes: [] },
): MetadataRoute.Sitemap {
  // Both homepages (`/en` since Owner 2026-12-17 request 5), in every mode: they answer 200 with the CMS off too.
  const homes = [{ url: `${SITE_URL}/` }, { url: `${SITE_URL}${homePath("en")}` }];
  if (publications === null) return homes;
  const lastModified = (value: string | null) => (value ? { lastModified: value } : {});
  return [
    ...homes,
    ...LOCALES.map((locale) => ({ url: `${SITE_URL}${indexHref(locale, {}, 1)}` })),
    ...aboutLocales.map(({ locale, updatedAt }) => ({
      url: `${SITE_URL}${aboutPath(locale)}`,
      ...lastModified(updatedAt),
    })),
    ...publications.map((publication) => ({
      url: `${SITE_URL}/${publication.locale}/publications/${publication.slug}`,
      lastModified: publication.updatedAt,
    })),
    ...learningHub.catalogs.map((catalog) => ({ url: `${SITE_URL}${learningHubPath(catalog.locale)}`, ...lastModified(catalog.lastModified) })),
    ...learningHub.guides.flatMap((guide) => {
      const path = resourcePath(guide.locale, guide.slug);
      return path ? [{ url: `${SITE_URL}${path}`, ...lastModified(guide.lastModified) }] : [];
    }),
    ...events.indexes.map((index) => ({ url: `${SITE_URL}${eventsPath(index.locale)}`, ...lastModified(index.lastModified) })),
    ...events.events.map((event) => ({ url: `${SITE_URL}${eventPath(event.locale, event.slug)}`, ...lastModified(event.lastModified) })),
    ...join.indexes.map((index) => ({ url: `${SITE_URL}${joinPath(index.locale)}`, ...lastModified(index.lastModified) })),
  ];
}

/**
 * The privacy page (DEC-020 Accepted for MVP, DECISIONS §2.29 item 2):
 * indexable like the other public pages. `<title>` from the content with the
 * site-name template, its description, a self canonical `/{locale}/privacy`,
 * hreflang for both locales (the static page always exists in both), Open
 * Graph `website` with `/og/site`.
 */
export function privacyMetadata(locale: Locale, text: { title: string; description: string }): Metadata {
  const canonical = privacyPath(locale);
  const ogTitle = `${text.title} — ${SITE_NAME}`;
  return {
    title: text.title,
    description: text.description,
    alternates: { canonical, languages: Object.fromEntries(LOCALES.map((code) => [code, privacyPath(code)])) },
    ...social({ type: "website", locale, title: ogTitle, description: text.description, url: canonical, image: generatedImage("/og/site", SITE_NAME) }),
  };
}

/**
 * Sitemap entries of the privacy page in both locales (§2.29 item 2). The
 * page is static and live in every mode, so app/sitemap.ts adds these with
 * the CMS on and off; `lastmod` is the date of the text.
 */
export function privacySitemapEntries(): MetadataRoute.Sitemap {
  return LOCALES.map((locale) => ({ url: `${SITE_URL}${privacyPath(locale)}`, lastModified: PRIVACY_LAST_UPDATED }));
}

/**
 * Download routes that Production's robots.txt closes to crawlers: PDFs are
 * not indexed (DECISIONS §2.14 decision 6, §2.22 decision 16; the toolkit
 * route by the Owner's answer 6 to the M4 PR-1 plan). The routes also send
 * `X-Robots-Tag: noindex` (lib/publications/file-download.ts).
 */
export const ROBOTS_DISALLOWED_DOWNLOADS = ["/api/files/", "/api/learning-hub/files/"] as const;

/**
 * robots.txt: crawling and the sitemap on Production only, without the
 * download routes; `Disallow: /` elsewhere (Owner M3-07 decision 4).
 */
export function robotsFor(production: boolean): MetadataRoute.Robots {
  if (!production) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...ROBOTS_DISALLOWED_DOWNLOADS] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
