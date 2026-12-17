import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SkeletonCard } from "@/components/ui/skeleton-card";
import { getHomepageLearningHub } from "@/lib/cms/public-content";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import { isCmsEnabled } from "@/payload/env";

/**
 * Cards of the "Mulai dari sini" / "Start here" section of `/` and `/en`
 * (M8-01, DECISIONS §2.27 request 9, answer 8; `/en` since Owner 2026-12-17
 * request 5): up to three newest Learning Hub resources of the homepage
 * locale; while that catalog has none (or the CMS is off, or the read
 * failed) three skeleton cards stand in (`data-home-start-skeleton`), and
 * real cards replace them once content exists. Request-time read inside
 * Suspense (the homepage shell stays static, a publish shows without a
 * deploy); `getHomepageLearningHub` never throws. Each skeleton shows the
 * locale's placeholder word ("Segera Hadir" / "Coming Soon") centred in its
 * media area (Owner request of 2026-12-16).
 */
const gridClass = "mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3";

function Skeletons({ locale }: { locale: Locale }) {
  const comingSoon = getDictionary(locale).events.comingSoon;
  return (
    <ul className={gridClass} data-home-start-skeletons>
      {[0, 1, 2].map((index) => (
        <li data-home-start-skeleton key={index}>
          <SkeletonCard aspect="aspect-[4/3]" label={comingSoon} />
        </li>
      ))}
    </ul>
  );
}

async function StartHereContent({ locale }: { locale: Locale }) {
  await connection();
  const hub = await getHomepageLearningHub(locale);
  if (!hub) return <Skeletons locale={locale} />;
  const labels = getDictionary(locale).learningHub;
  return (
    <ul className={gridClass} data-home-start-cards>
      {hub.cards.map((card) => (
        <li className="flex flex-col border-t-2 border-ink pt-5" data-home-start-card={card.type} key={card.id}>
          <p className="eyebrow text-brand-700">{labels.types[card.type]}</p>
          <h3 className="mt-3 text-xl font-bold tracking-[-0.01em] text-ink">{card.title}</h3>
          {card.summary ? <p className="mt-3 line-clamp-2 text-base leading-relaxed text-muted">{card.summary}</p> : null}
          {card.href ? (
            <Link
              className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-900"
              href={card.href}
            >
              {card.type === "toolkit" ? labels.readToolkit : labels.read}
            </Link>
          ) : card.youtube ? (
            <a
              className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-900"
              href={card.youtube.watchUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              {labels.watch}
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function StartHereCards({ locale = "id" }: { locale?: Locale }) {
  if (!isCmsEnabled()) return <Skeletons locale={locale} />;
  return (
    <Suspense fallback={<Skeletons locale={locale} />}>
      <StartHereContent locale={locale} />
    </Suspense>
  );
}
