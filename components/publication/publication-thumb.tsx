import Image from "next/image";
import { PublicationCover } from "@/components/home/publication-cover";
import type { PublicationCoverImage } from "@/lib/publications/cover";

/**
 * Cover of a publication row or card (M8-01, DECISIONS §2.27 answers 2, 6):
 * the uploaded image cover cropped to 3:4, else the branded placeholder
 * (design tokens + Publication Type + title). Decorative next to the title
 * link: the placeholder is `aria-hidden` and the image keeps the editor's
 * alt text. Image props follow publication-detail.tsx (`unoptimized`: the
 * Supabase public URL is served as stored, DECISIONS §2.23 decision 12).
 */
export function PublicationThumb({
  cover,
  title,
  typeName,
  className = "",
}: {
  cover: PublicationCoverImage | null;
  title: string;
  typeName: string | null;
  className?: string;
}) {
  if (!cover) {
    return <PublicationCover className={`w-full ${className}`} size="sm" title={title} tone="blue" type={typeName} />;
  }
  return (
    <div
      className={`aspect-[3/4] w-full overflow-hidden rounded-lg border border-line bg-silver ${className}`}
      data-publication-cover="image"
    >
      <Image
        alt={cover.alt}
        className="h-full w-full object-cover"
        height={cover.height}
        src={cover.url}
        unoptimized
        width={cover.width}
      />
    </div>
  );
}
