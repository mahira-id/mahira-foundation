import Link from "next/link";
import { GridIcon, ListIcon } from "@/components/ui/icons";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import { indexHref, type IndexFilters, type IndexView } from "@/lib/publications/index-params";

/**
 * List / grid switch of the publication index (M8-01, DECISIONS §2.27
 * answer 5): two plain links to the same filters and page with or without
 * `view=grid`, so it works without JavaScript and the layout is shareable.
 * The current layout carries `aria-current="true"`. Each link has an inline
 * SVG icon before its label (list, grid; decorative, `aria-hidden`). The
 * toggle sits in the filter row (`IndexFilters` `viewToggle`).
 */
export function ViewToggle({
  locale,
  filters,
  page,
  view,
}: {
  locale: Locale;
  filters: IndexFilters;
  page: number;
  view: IndexView | undefined;
}) {
  const dictionary = getDictionary(locale).publications;
  const options: { key: "list" | "grid"; label: string; href: string }[] = [
    { key: "list", label: dictionary.viewList, href: indexHref(locale, filters, page) },
    { key: "grid", label: dictionary.viewGrid, href: indexHref(locale, filters, page, "grid") },
  ];
  const current = view === "grid" ? "grid" : "list";
  return (
    <nav aria-label={dictionary.viewLabel} className="flex items-center gap-2" data-index-view-toggle>
      {options.map((option) => (
        <Link
          aria-current={option.key === current ? "true" : undefined}
          className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-sm border px-3 text-sm font-semibold transition-colors ${option.key === current
            ? "border-ink bg-ink text-white"
            : "border-line text-ink hover:border-brand-500 hover:text-brand-700"
            }`}
          data-view={option.key}
          href={option.href}
          key={option.key}
        >
          {option.key === "grid" ? <GridIcon className="h-4 w-4 shrink-0" /> : <ListIcon className="h-4 w-4 shrink-0" />}
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
