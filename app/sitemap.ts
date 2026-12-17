import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getEventsSitemap, getJoinSitemap, getLearningHubSitemap, getPublicAboutLocales, getSitemapPublications } from "@/lib/cms/public-content";
import { privacySitemapEntries, sitemapEntries } from "@/lib/seo/metadata";
import { isCmsEnabled } from "@/payload/env";
/**
 * /sitemap.xml (M3-07, DEC-021, Owner M3-07 decision 4). With the CMS off
 * it is static and lists the homepages `/` and `/en` (Owner 2026-12-17
 * request 5) and the privacy page. With the CMS on (also in Vercel
 * Production since M4 PR-2, DECISIONS §2.22 decision 6)
 * it is read at request time through the public read layer (no
 * `"use cache"`, so no cache tag to revalidate; a publish or unpublish shows
 * on the next request): `/`, `/en`, both indexes, the About page of each locale
 * where it exists (M3-09, DECISIONS §2.15 decision 8), every published +
 * public detail page with its `updatedAt`, and the Learning Hub catalog of
 * each locale where it exists plus every visible guide (M3-12, DECISIONS
 * §2.16 decision 13A), and the events index of both locales plus every
 * visible event page (M8-02, DECISIONS §2.27), and the Join index of both
 * locales (M8-03; the apply pages are `noindex` and never listed). A failed read throws (HTTP
 * 500; the read layer logs the error name only). The static privacy page of
 * both locales comes last in both modes (DECISIONS §2.29 item 2).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isCmsEnabled()) return [...sitemapEntries(null), ...privacySitemapEntries()];
  await connection();
  return [
    ...sitemapEntries(
      await getSitemapPublications(),
      await getPublicAboutLocales(),
      await getLearningHubSitemap(),
      await getEventsSitemap(),
      await getJoinSitemap(),
    ),
    ...privacySitemapEntries(),
  ];
}
