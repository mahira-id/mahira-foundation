import { OpportunityCard } from "@/components/join/opportunity-card";
import { SkeletonCard } from "@/components/ui/skeleton-card";
import type { Locale } from "@/lib/i18n/locales";
import type { OpportunityCard as OpportunityCardModel } from "@/lib/join/opportunity-view";
const COLUMNS = "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4";
/** The cards have no image, so the skeleton's media area is a short bar. */
const MEDIA_ASPECT = "aspect-[16/7]";
/**
 * The Join grid (M8-03, DECISIONS §2.27 answer 4): 4 columns on desktop, 2
 * on tablet, 1 on mobile. Only called with at least one position: with none
 * the page shows the empty text alone (Owner request 3).
 */
export function OpportunityGrid({ opportunities, locale }: { opportunities: OpportunityCardModel[]; locale: Locale }) {
  return (
    <ul className={COLUMNS} data-join-grid>
      {opportunities.map((opportunity) => (
        <li key={opportunity.id}>
          <OpportunityCard locale={locale} opportunity={opportunity} />
        </li>
      ))}
    </ul>
  );
}
/** Four label-less skeleton cards while the index loads (Suspense fallback of the page). */
export function OpportunityGridFallback() {
  return (
    <ul aria-hidden="true" className={COLUMNS} data-join-grid-loading>
      {Array.from({ length: 4 }, (_, index) => (
        <li key={index}>
          <SkeletonCard aspect={MEDIA_ASPECT} />
        </li>
      ))}
    </ul>
  );
}
