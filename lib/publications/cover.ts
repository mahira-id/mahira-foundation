/**
 * Publication cover image (M3-05 detail page; since M8-01 also the index
 * rows, the grid and the homepage tabs, DECISIONS §2.27). Pure: no I/O.
 */

/** A cover relation as the Local API returns it: an id when not populated, else the (selected) Media document. */
export type MediaRelation =
  | number
  | {
    url?: string | null;
    alt?: string | null;
    mimeType?: string | null;
    width?: number | null;
    height?: number | null;
  }
  | null
  | undefined;

export type PublicationCoverImage = { url: string; alt: string; width: number; height: number };

/**
 * Only a populated image Media with a URL and its size is a cover; a PDF,
 * an id (Media not readable) or missing data gives the typographic cover.
 */
export function coverOf(value: MediaRelation): PublicationCoverImage | null {
  if (!value || typeof value === "number") return null;
  const { url, mimeType, width, height } = value;
  if (typeof url !== "string" || !url) return null;
  if (typeof mimeType !== "string" || !mimeType.startsWith("image/")) return null;
  if (typeof width !== "number" || typeof height !== "number" || width <= 0 || height <= 0) return null;
  return { url, alt: value.alt ?? "", width, height };
}
