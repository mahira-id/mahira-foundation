import Link from "next/link";
import { AccessBadge } from "@/components/home/access-badge";
import { PublicationThumb } from "@/components/publication/publication-thumb";
import type { Locale } from "@/lib/i18n/locales";
import type { IndexItem } from "@/lib/publications/index-view";

/**
 * Cards of the publication index, grid layout (`?view=grid`; M8-01,
 * DECISIONS §2.27 answers 4, 5): 4 columns on desktop, 2 on tablet, 1 on
 * mobile. Same data, order and title link (`data-publication-slug`) as the
 * list; the cover on top, then the metadata line, title, authors, a summary
 * clamped to two lines and the access badge. The title link is stretched
 * over the card.
 */
export function PublicationGrid({ items, locale }: { items: IndexItem[]; locale: Locale }) {
  return (
    <ol className="mt-5 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4" data-index-grid>
      {items.map((item) => (
        <li className="relative flex min-w-0 flex-col" key={item.slug}>
          <PublicationThumb cover={item.cover} title={item.title} typeName={item.typeName} />
          <p className="mt-4 flex flex-wrap items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-muted" data-index-meta>
            {item.typeName ? <span>{item.typeName}</span> : null}
            {item.dateLabel && item.typeName ? (
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-dark-silver" />
            ) : null}
            {item.publishedAt && item.dateLabel ? <time dateTime={item.publishedAt}>{item.dateLabel}</time> : null}
          </p>
          <h2 className="mt-2 text-lg font-bold leading-tight tracking-[-0.02em] text-ink">
            <Link
              className="underline-offset-4 transition-colors after:absolute after:inset-0 hover:text-brand-700 hover:underline"
              data-publication-slug={item.slug}
              href={`/${locale}/publications/${item.slug}`}
            >
              {item.title}
            </Link>
          </h2>
          {item.authorNames ? <p className="mt-1 text-sm text-muted">{item.authorNames}</p> : null}
          {item.summary ? <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-muted">{item.summary}</p> : null}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {item.topicName ? <span className="text-sm font-medium text-muted">{item.topicName}</span> : null}
            <AccessBadge level={item.accessLevel} locale={locale} />
          </div>
        </li>
      ))}
    </ol>
  );
}
