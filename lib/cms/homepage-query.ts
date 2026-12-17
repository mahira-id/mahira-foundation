/**
 * Server-only. Field selection of the homepage `/` and the publication index
 * (M3-04, DECISIONS §2.7). Since M8-01 the homepage publications come from
 * the index queries (lib/cms/publication-index-query.ts, the tabs of
 * lib/home/homepage-tabs.ts); the "Bidang kerja" read was removed with the
 * block (Owner 2026-12-17, request 1).
 */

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

