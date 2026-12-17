import { eventsPath } from "@/lib/events/event-view";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { homePath, type Locale } from "@/lib/i18n/locales";
import { joinPath } from "@/lib/join/opportunity-view";
import { indexHref } from "@/lib/publications/index-params";
import { learningHubPath } from "@/lib/publications/preview";

/**
 * Header and footer menu items (M8-01, DECISIONS §2.27 requests 5, 6, 8).
 * Pure: no I/O. Every item opens a page, never a homepage section (no `#`).
 * Publikasi and Learning Hub show whenever the CMS is on, also without
 * content (their pages then show an empty state); with the CMS off those
 * pages answer 404 (proxy.ts), so only Beranda is left. Tentang shows only
 * while the About page of the locale is visible (`aboutHref` from
 * getAboutHref). Beranda / Home only where the caller asks for it
 * (`withHome`); it opens the homepage of the locale (`homePath`: `/` or
 * `/en`, Owner 2026-12-17 request 5).
 */
export type NavKey = "home" | "publications" | "learning-hub" | "about" | "events" | "join";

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
  if (withHome) items.push({ key: "home", href: homePath(locale), label: nav.home });
  if (!cms) return items;
  items.push({ key: "publications", href: indexHref(locale, {}, 1), label: nav.publications });
  items.push({ key: "learning-hub", href: learningHubPath(locale), label: nav.learningHub });
  if (aboutHref) items.push({ key: "about", href: aboutHref, label: nav.about });
  return items;
}

/**
 * Footer "Jelajahi" list: the header items, then "Acara" (M8-02) and
 * "Bergabung" (M8-03; DECISIONS §2.27 request 5, answer 19) while the CMS is
 * on; Events and Join are not header items. The Join index exists while the
 * CMS is on (it shows its empty text without positions), the form behind it
 * opens only with the CMS switch.
 */
export function footerNav(locale: Locale, options: NavOptions): NavItem[] {
  const items = primaryNav(locale, options);
  if (options.cms) items.push({ key: "events", href: eventsPath(locale), label: getDictionary(locale).nav.events });
  if (options.cms) items.push({ key: "join", href: joinPath(locale), label: getDictionary(locale).nav.join });
  return items;
}
