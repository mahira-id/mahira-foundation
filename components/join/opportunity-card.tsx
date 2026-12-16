import Link from "next/link";
import { ArrowIcon } from "@/components/ui/icons";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import type { OpportunityCard as OpportunityCardModel } from "@/lib/join/opportunity-view";
/**
 * One position card of the Join index (M8-03, DECISIONS §2.27 answers 4,
 * 19). Server component, no data access. Structure kept by any restyling
 * (asserted by tests/integration/join.test.ts): `<article data-join-card
 * data-join-slug>` with the place when set, a heading, a summary clamped to
 * two lines and the Apply link `a[data-join-apply]` to the apply page. The
 * accessible name of the link adds the position title (sr-only), because
 * every card has the same visible word. `as` is the heading level under the
 * page H1. Plain text only (no markup from the CMS).
 */
export function OpportunityCard({ opportunity, locale, as: Heading = "h2" }: { opportunity: OpportunityCardModel; locale: Locale; as?: "h2" | "h3" }) {
  const labels = getDictionary(locale).join;
  return (
    <article className="flex h-full flex-col rounded-lg border border-line bg-white p-6" data-join-card data-join-slug={opportunity.slug}>
      {opportunity.location ? (
        <p className="eyebrow text-brand-700" data-join-location>
          {opportunity.location}
        </p>
      ) : null}
      <Heading className={`${opportunity.location ? "mt-3 " : ""}text-xl font-bold leading-tight tracking-[-0.01em] text-ink`}>{opportunity.title}</Heading>
      <p className="mt-3 line-clamp-2 text-base leading-relaxed text-muted">{opportunity.summary}</p>
      <div className="mt-auto pt-6">
        <Link className="btn btn-primary" data-join-apply href={opportunity.applyHref}>
          {labels.apply}
          <span className="sr-only"> : {opportunity.title}</span>
          <ArrowIcon className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}
