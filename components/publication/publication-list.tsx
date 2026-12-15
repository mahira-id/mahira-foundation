import Link from "next/link";
import { AccessBadge } from "@/components/home/access-badge";
import { PublicationThumb } from "@/components/publication/publication-thumb";
import type { Locale } from "@/lib/i18n/locales";
import type { IndexItem } from "@/lib/publications/index-view";

/**
 * Rows of the publication index, list layout (the default; M3-05, DECISIONS
 * §2.11 P15 A; cover and metadata line since M8-01, §2.27 answer 2): the
 * cover on the left where the date and type used to be, then the metadata
 * line (type, date), the title, authors, a summary clamped to two lines, the
 * primary topic and the access badge. The title link holds the title text
 * only and carries `data-publication-slug` (the integration tests read both
 * from the HTML); it is stretched over the whole row, so the cover needs no
 * second link.
 */
export function PublicationList({ items, locale }: { items: IndexItem[]; locale: Locale }) {
  return (
    <ol className="mt-6 border-t border-line" data-index-list>
      {items.map((item) => (
        <li
          className="relative grid grid-cols-[6rem_1fr] gap-4 border-b border-line py-6 sm:grid-cols-[8rem_1fr] md:gap-6 md:py-7"
          key={item.slug}
        >
          <PublicationThumb cover={item.cover} title={item.title} typeName={item.typeName} />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-muted" data-index-meta>
              {item.typeName ? <span>{item.typeName}</span> : null}
              {item.dateLabel && item.typeName ? (
                <span aria-hidden="true" className="h-1 w-1 rounded-full bg-dark-silver" />
              ) : null}
              {item.publishedAt && item.dateLabel ? <time dateTime={item.publishedAt}>{item.dateLabel}</time> : null}
            </p>
            <h2 className="mt-2 text-lg font-bold leading-tight tracking-[-0.02em] text-ink md:text-xl">
              <Link
                className="underline-offset-4 transition-colors after:absolute after:inset-0 hover:text-brand-700 hover:underline"
                data-publication-slug={item.slug}
                href={`/${locale}/publications/${item.slug}`}
              >
                {item.title}
              </Link>
            </h2>
            {item.authorNames ? <p className="mt-1 text-sm text-muted">{item.authorNames}</p> : null}
            {item.summary ? (
              <p className="mt-3 line-clamp-2 max-w-2xl text-sm leading-relaxed text-muted">{item.summary}</p>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {item.topicName ? <span className="text-sm font-medium text-muted">{item.topicName}</span> : null}
              <AccessBadge level={item.accessLevel} locale={locale} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
