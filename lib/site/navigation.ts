import { eventsPath } from "@/lib/events/event-view";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import { indexHref } from "@/lib/publications/index-params";
import { learningHubPath } from "@/lib/publications/preview";

/**
 * Header and footer menu items (M8-01, DECISIONS §2.27 requests 5, 6, 8).
 * Pure: no I/O. Every item opens a page, never a homepage section (no `#`).
 * Publikasi and Learning Hub show whenever the CMS is on, also without
 * content (their pages then show an empty state); with the CMS off those
 * pages answer 404 (proxy.ts), so only Beranda is left. Tentang shows only
 * while the About page of the locale is visible (`aboutHref` from
 * getAboutHref). Beranda only where the caller asks for it (`withHome`: the
 * homepage `/`, which is Indonesian only).
 */
export type NavKey = "home" | "publications" | "learning-hub" | "about" | "events";

export type NavItem = { key: NavKey; href: string; label: string };

export type NavOptions = {
  /** isCmsEnabled(). */
  cms: boolean;
  /** Path of the visible About page of this locale, else null. */
  aboutHref: string | null;
  withHome?: boolean;
};

/** Header menu in display order: Beranda (optional), Publikasi, Learning Hub, Tentang. */
export function primaryNav(locale: Locale, { cms, aboutHref, withHome = false }: NavOptions): NavItem[] {
  const { nav } = getDictionary(locale);
  const items: NavItem[] = [];
  if (withHome) items.push({ key: "home", href: "/", label: nav.home });
  if (!cms) return items;
  items.push({ key: "publications", href: indexHref(locale, {}, 1), label: nav.publications });
  items.push({ key: "learning-hub", href: learningHubPath(locale), label: nav.learningHub });
  if (aboutHref) items.push({ key: "about", href: aboutHref, label: nav.about });
  return items;
}

/**
 * Footer "Jelajahi" list: the header items, then "Acara" (M8-02, DECISIONS
 * §2.27 request 5, answer 19) while the CMS is on; Events is not a header
 * item. "Bergabung" joins this list with its page (M8-03).
 */
export function footerNav(locale: Locale, options: NavOptions): NavItem[] {
  const items = primaryNav(locale, options);
  if (options.cms) items.push({ key: "events", href: eventsPath(locale), label: getDictionary(locale).nav.events });
  return items;
}
