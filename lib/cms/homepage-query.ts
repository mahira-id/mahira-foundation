import type { Payload } from "payload";

/**
 * Server-only. Local API queries of the homepage `/` (M3-04, DECISIONS §2.7).
 * Anonymous reads, like lib/cms/public-content.ts: no `user`,
 * `overrideAccess: false`, `draft: false`, `fallbackLocale: false`, so
 * Payload access limits publications to published + public (DEC-002).
 * `payload` is only the `find` method, so unit tests pass a fake. Since
 * M8-01 the homepage publications come from the index queries
 * (lib/cms/publication-index-query.ts, the tabs of lib/home/homepage-tabs.ts).
 */
type FindPort = Pick<Payload, "find">;

/** Row fields of the homepage and the publication index (M3-05; cover since M8-01); no staff field. */
export const PUBLICATION_SELECT = {
  title: true,
  slug: true,
  summary: true,
  publishedAt: true,
  accessLevel: true,
  publicationType: true,
  topics: true,
  authors: true,
  coverImage: true,
  createdAt: true,
} as const;

/**
 * Names of the relations, and the cover fields of lib/publications/cover.ts.
 * The storage adapter builds a cover's `url` after the read from
 * `filename`, `prefix` and `_objectKey` (payload.config.ts generateFileURL),
 * so those are selected too; without them `url` is null.
 */
export const PUBLICATION_POPULATE = {
  "publication-types": { name: true },
  topics: { name: true },
  authors: { displayName: true },
  media: { url: true, alt: true, width: true, height: true, mimeType: true, filename: true, prefix: true, _objectKey: true },
} as const;

/** Active topics (P10 A); the Indonesian-name filter and the sort are in toHomeTopics. */
export async function findActiveTopics(payload: FindPort) {
  const result = await payload.find({
    collection: "topics",
    where: { isActive: { equals: true } },
    locale: "id",
    fallbackLocale: false,
    overrideAccess: false,
    depth: 0,
    limit: 100,
    select: { name: true, slug: true, description: true, isActive: true },
  });
  return result.docs;
}
