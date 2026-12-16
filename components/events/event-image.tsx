import Image from "next/image";
import { MahiraMark } from "@/components/brand/mahira";
import type { PublicationCoverImage } from "@/lib/publications/cover";

/**
 * Image of an event card or page (M8-02, DECISIONS §2.27 answer 1 of
 * 2026-12-16): the uploaded image shown in a portrait 1080 × 1350 frame
 * (4:5, the Instagram feed size; cropped with
 * `object-cover` when the upload has another ratio), else a decorative
 * branded placeholder (Mahira mark on the brand colour; no text, so no
 * invented content). Image props follow components/publication/
 * publication-thumb.tsx (`unoptimized`: the Supabase public URL is served as
 * stored, DECISIONS §2.23 decision 12). Tokens only (DEC-024).
 */
export function EventImage({ image, priority = false }: { image: PublicationCoverImage | null; priority?: boolean }) {
  if (!image) {
    return (
      <div
        aria-hidden="true"
        className="flex aspect-[1080/1350] w-full items-center justify-center overflow-hidden rounded-lg bg-brand-500 text-white"
        data-event-image="placeholder"
      >
        <MahiraMark className="h-1/3 w-auto opacity-70" />
      </div>
    );
  }
  return (
    <div className="aspect-[1080/1350] w-full overflow-hidden rounded-lg border border-line bg-silver" data-event-image="image">
      <Image
        alt={image.alt}
        className="h-full w-full object-cover"
        height={image.height}
        priority={priority}
        src={image.url}
        unoptimized
        width={image.width}
      />
    </div>
  );
}
