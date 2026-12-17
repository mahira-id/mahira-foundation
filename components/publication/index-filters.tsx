import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";

import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import { hasFilter, indexHref, SEARCH_MAX_LENGTH, type IndexFilterKey, type IndexQuery } from "@/lib/publications/index-params";
import type { IndexFacets, IndexOption } from "@/lib/publications/index-view";

/**
 * Search and filters of the publication index (M3-05, DECISIONS §2.11 P1 A,
 * P2 A; M3-06, §2.12 P3): one GET form (`next/form`, works without
 * JavaScript). The search field `q` comes first and the selects follow, so
 * the browser submits `?q=&type=&topic=&year=` in the URL order; blank
 * values are ignored by `readIndexQuery`. Submitting drops `page`, so the
 * list goes back to page 1. The clear link shows whenever the URL has a
 * search or filter value. `searchable` is false only for the empty catalog
 * (nothing to search): then no form renders (SRS FR-005). `viewToggle` (the
 * list / grid links, passed by the page while there are rows) sits in the
 * same row after the form, so the page has one control band instead of two.
 */
export function IndexFilters({
  locale,
  facets,
  query,
  searchable,
  viewToggle,
}: {
  locale: Locale;
  facets: IndexFacets;
  query: IndexQuery;
  searchable: boolean;
  viewToggle?: ReactNode;
}) {
  const dictionary = getDictionary(locale).publications;
  const selects: { key: IndexFilterKey; label: string; options: IndexOption[] }[] = [
    { key: "type", label: dictionary.type, options: facets.types },
    { key: "topic", label: dictionary.topic, options: facets.topics },
    { key: "year", label: dictionary.year, options: facets.years },
  ];
  const shown = selects.filter((select) => select.options.length > 0);
  const filtered = hasFilter(query);
  if (!searchable && !filtered) return null;

  return (
    <div className="mt-10 flex flex-wrap items-end gap-x-4 gap-y-4 border-y border-line py-5">
      {searchable ? (
        <Form
          action={`/${locale}/publications`}
          aria-label={dictionary.filtersLabel}
          className="flex flex-wrap items-end gap-x-3 gap-y-4"
        >
          <div className="flex min-w-56 flex-col gap-2 sm:w-56">
            <label className="eyebrow text-muted" htmlFor="filter-q">
              {dictionary.searchLabel}
            </label>
            <input
              className="min-h-11 rounded-sm border border-line bg-white px-3 text-sm text-ink"
              defaultValue={query.q ?? ""}
              enterKeyHint="search"
              id="filter-q"
              // A new key remounts the input when the URL value changes
              // (client navigation keeps uncontrolled inputs otherwise).
              key={`q:${query.q ?? ""}`}
              maxLength={SEARCH_MAX_LENGTH}
              name="q"
              type="search"
            />
          </div>
          {shown.map((select) => {
            // Only a known value is preselected; an unknown one shows "Semua".
            const current = select.options.some((option) => option.value === query[select.key]) ? (query[select.key] ?? "") : "";
            return (
              <div className="flex min-w-36 max-w-48 flex-col gap-2" key={select.key}>
                <label className="eyebrow text-muted" htmlFor={`filter-${select.key}`}>
                  {select.label}
                </label>
                {/* The native arrow is replaced (`appearance-none`) by one drawn inside the right padding, so it never overlaps the text. */}
                <div className="relative">
                  <select
                    className="min-h-11 w-full appearance-none rounded-sm border border-line bg-white py-2 pl-3 pr-10 text-sm text-ink"
                    defaultValue={current}
                    id={`filter-${select.key}`}
                    // A new key remounts the select when the URL value changes
                    // (client navigation keeps uncontrolled selects otherwise).
                    key={`${select.key}:${current}`}
                    name={select.key}
                  >
                    <option value="">{dictionary.all}</option>
                    {select.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink" />
                </div>
              </div>
            );
          })}
          {query.view === "grid" ? <input name="view" type="hidden" value="grid" /> : null}
          <button className="btn btn-primary min-h-11" type="submit">
            {dictionary.apply}
          </button>
        </Form>
      ) : null}
      {filtered ? (
        <Link className="min-h-11 py-3 text-sm font-semibold text-brand-700 underline underline-offset-4" href={indexHref(locale, {}, 1, query.view)}>
          {query.q ? dictionary.clearSearch : dictionary.clear}
        </Link>
      ) : null}
      {viewToggle ? <div className="lg:ml-auto">{viewToggle}</div> : null}
    </div>
  );
}
