import Link from "next/link";
import type { ReactNode } from "react";
import { AccessBadge } from "@/components/home/access-badge";
import { PublicationThumb } from "@/components/publication/publication-thumb";
import { ArrowIcon } from "@/components/ui/icons";
import type { HomePublication, HomeTab } from "@/lib/home/homepage-view";
import type { Locale } from "@/lib/i18n/locales";
import { homeCopy } from "@/lib/landing-content";
import { indexHref } from "@/lib/publications/index-params";

/**
 * Panel of one Publication Type tab on `/` and `/en` (M8-01, DECISIONS
 * §2.27 answer 7; Celios concept): numbered rows with the cover on the
 * left, then the metadata line (type, primary topic, date) and the title,
 * and a "Lihat semua" / "See all" link to the index of the homepage locale
 * filtered by this type. Server component: the rows are in the HTML whether
 * or not the tab is selected. Texts and links follow `locale`.
 */
export function HomePublicationRows({ tab, locale = "id" }: { tab: HomeTab; locale?: Locale }) {
  return (
    <>
      <ol className="mt-8 border-t border-line">
        {tab.items.map((item, index) => (
          <li
            className="relative grid grid-cols-[2rem_4.5rem_1fr] items-start gap-4 border-b border-line py-5 sm:grid-cols-[3rem_6rem_1fr] md:gap-6 md:py-6"
            data-home-row={item.slug}
            key={item.slug}
          >
            <span className="pt-1 text-xs font-bold tabular-nums text-muted">{String(index + 1).padStart(2, "0")}</span>
            <PublicationThumb cover={item.cover} title={item.title} typeName={item.typeName} />
            <div className="min-w-0">
              <MetaLine item={item} />
              <h3 className="mt-2 text-lg font-bold leading-tight tracking-[-0.02em] text-ink md:text-xl">
                <Link
                  className="underline-offset-4 transition-colors after:absolute after:inset-0 hover:text-brand-700 hover:underline"
                  data-home-read={item.slug}
                  href={`/${locale}/publications/${item.slug}`}
                >
                  {item.title}
                </Link>
              </h3>
              {item.authorNames ? <p className="mt-1 text-sm text-muted">{item.authorNames}</p> : null}
              <div className="mt-3">
                <AccessBadge level={item.accessLevel} locale={locale} />
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-6">
        <Link
          className="inline-flex min-h-11 items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-700 transition-colors hover:text-brand-900"
          data-home-tab-all={tab.slug}
          href={indexHref(locale, { type: tab.slug }, 1)}
        >
          {homeCopy[locale].publications.typeLink.replace("{type}", tab.name)}
          <ArrowIcon className="h-3.5 w-3.5" />
        </Link>
      </p>
    </>
  );
}

/** Type, primary topic and date, with a dot between the parts that exist. */
function MetaLine({ item }: { item: HomePublication }) {
  const parts: ReactNode[] = [];
  if (item.typeName) parts.push(<span key="type">{item.typeName}</span>);
  if (item.topicName) parts.push(<span key="topic">{item.topicName}</span>);
  if (item.publishedAt && item.dateLabel) {
    parts.push(
      <time dateTime={item.publishedAt} key="date">
        {item.dateLabel}
      </time>,
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-muted">
      {parts.flatMap((part, index) =>
        index === 0
          ? [part]
          : [<span aria-hidden="true" className="h-1 w-1 rounded-full bg-dark-silver" key={`dot-${index}`} />, part],
      )}
    </p>
  );
}
