import { HOME_TAB_LIMIT, toHomePublication, type HomePublication, type HomePublicationDoc, type HomeTab } from "@/lib/home/homepage-view";
import type { Locale } from "@/lib/i18n/locales";
import { inIdOrder, orderRefs, type IndexRef, type IndexTermDoc } from "@/lib/publications/index-view";

/**
 * Publication Type tabs of the homepages `/` and `/en` (M8-01, DECISIONS
 * §2.27 answer 7; `/en` since Owner 2026-12-17 request 5). Pure: no I/O. Its
 * own module because it reuses the index order
 * (lib/publications/index-view.ts), which itself imports
 * lib/home/homepage-view.ts. lib/cms/public-content.ts runs the anonymous
 * index scan of the publications of the homepage locale, plans the tabs here, reads the
 * rows of every planned id in one query and assembles the tabs.
 */

export type HomeTabPlan = { slug: string; name: string; ids: number[] };

export type HomeTabsPlan = {
  /** The newest visible publication (the hero cover), or null without any. */
  leadId: number | null;
  tabs: HomeTabPlan[];
};

const TAB_COLLATORS: Record<Locale, Intl.Collator> = { id: new Intl.Collator("id"), en: new Intl.Collator("en") };

function nonEmpty(value: string | null | undefined): string | null {
  return value && value.trim() ? value : null;
}

/**
 * Tabs: the active Publication Types with a name in the locale that at least
 * one visible publication uses, sorted by name (then slug); each with its
 * first HOME_TAB_LIMIT publications in index order (dated newest first,
 * then undated by createdAt; orderRefs). A publication is only in the tab of
 * its own type. The lead is the first publication of the whole order, also
 * when it has no type or an inactive one.
 */
export function planHomepageTabs(refs: IndexRef[], types: IndexTermDoc[], locale: Locale = "id"): HomeTabsPlan {
  const ordered = orderRefs(refs);
  const named = new Map<number, { slug: string; name: string }>();
  const slugs = new Set<string>();
  for (const type of types) {
    const name = nonEmpty(type.name);
    if (type.isActive !== true || !name || named.has(type.id) || slugs.has(type.slug)) continue;
    named.set(type.id, { slug: type.slug, name });
    slugs.add(type.slug);
  }
  const tabs: HomeTabPlan[] = [];
  for (const [typeId, term] of named) {
    const ids = ordered
      .filter((ref) => ref.publicationType === typeId)
      .slice(0, HOME_TAB_LIMIT)
      .map((ref) => ref.id);
    if (ids.length > 0) tabs.push({ ...term, ids });
  }
  const collator = TAB_COLLATORS[locale];
  tabs.sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.slug, b.slug));
  return { leadId: ordered[0]?.id ?? null, tabs };
}

/** Ids to read for the homepage: the lead first, then every tab row, each once. */
export function homepageIds(plan: HomeTabsPlan): number[] {
  const ids = new Set<number>();
  if (plan.leadId !== null) ids.add(plan.leadId);
  for (const tab of plan.tabs) for (const id of tab.ids) ids.add(id);
  return [...ids];
}

/**
 * The lead and the tabs from the rows read for homepageIds. A row no longer
 * returned (unpublished between the two reads) is skipped, and a tab left
 * without rows is dropped.
 */
export function toHomepageContent(
  plan: HomeTabsPlan,
  docs: (HomePublicationDoc & { id: number })[],
  locale: Locale = "id",
): { publications: HomePublication[]; tabs: HomeTab[] } {
  const toItem = (doc: HomePublicationDoc) => toHomePublication(doc, locale);
  const lead = plan.leadId === null ? [] : inIdOrder(docs, [plan.leadId]);
  const tabs = plan.tabs
    .map((tab) => ({ slug: tab.slug, name: tab.name, items: inIdOrder(docs, tab.ids).map(toItem) }))
    .filter((tab) => tab.items.length > 0);
  return { publications: lead.map(toItem), tabs };
}
