/**
 * Placeholder card shown while a section has no content yet (M8-01,
 * DECISIONS §2.27 answers 8, 9). Decorative: `aria-hidden`, so a screen
 * reader skips it; an explanatory text goes next to the cards, not inside.
 * `label` is a visible word on the media area ("Segera Hadir" / "Coming Soon"
 * on the Events page). The pulse runs only when the visitor has not asked for reduced
 * motion. Tokens only (DEC-024).
 */
export function SkeletonCard({
  label,
  aspect = "aspect-[3/4]",
  className = "",
}: {
  label?: string;
  /** Tailwind aspect class of the media area. */
  aspect?: string;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={`flex flex-col gap-4 ${className}`} data-skeleton-card>
      {/* With a label the pulse runs on a layer behind the words: an animated opacity on the words themselves reads as low contrast to axe. */}
      <div
        className={`${aspect} relative flex w-full items-center justify-center overflow-hidden rounded-lg border border-line bg-white${label ? "" : " motion-safe:animate-pulse"}`}
      >
        {label ? (
          <>
            <span className="absolute inset-0 bg-silver motion-safe:animate-pulse" />
            <span className="relative text-sm font-bold uppercase tracking-[0.14em] text-ink-soft">{label}</span>
          </>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 motion-safe:animate-pulse">
        <span className="block h-3 w-1/3 rounded-xs bg-line" />
        <span className="block h-5 w-11/12 rounded-xs bg-line" />
        <span className="block h-5 w-2/3 rounded-xs bg-line" />
        <span className="mt-1 block h-3 w-full rounded-xs bg-line" />
      </div>
    </div>
  );
}
