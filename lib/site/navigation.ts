import { eventsPath } from "@/lib/events/event-view";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { homePath, type Locale } from "@/lib/i18n/locales";
import { joinPath } from "@/lib/join/opportunity-view";
import { indexHref } from "@/lib/publications/index-params";
import { aboutPath, learningHubPath } from "@/lib/publications/preview";
/**
 * Header and footer menu items (M8-01, DECISIONS §2.27 requests 5, 6, 8).
 * Pure: no I/O. Every item opens a page, never a homepage section (no `#`).
 * Publikasi, Learning Hub and Tentang / About show whenever the CMS is on,
 * also without content (Owner 2026-12-17: "Tentang" is a permanent header
 * item; it no longer waits for a request-time About read, so it never pops
 * in after the page has loaded). A locale without a visible About page
 * answers its not-found page at `/{locale}/about`. With the CMS off those
 * pages answer 404 (proxy.ts), so the header menu is empty (the logo opens
 * the homepage). Beranda / Home is no header item since the Owner's
 * 2026-12-17 light-header request; it stays in the footer (`withHome`) and
 * opens the homepage of the locale (`homePath`: `/` or `/en`). "Acara" /
 * "Events" is a header item after Learning Hub (same request).
 */
export type NavKey = "home" | "publications" | "learning-hub" | "about" | "events" | "join";
export type NavItem = { key: NavKey; href: string; label: string };
export type NavOptions = {
  /** isCmsEnabled(). */
  cms: boolean;
  withHome?: boolean;
};
/** Header menu in display order: Publikasi, Learning Hub, Acara, Tentang (Beranda only with `withHome`, which the footer passes). */
export function primaryNav(locale: Locale, { cms, withHome = false }: NavOptions): NavItem[] {
  const { nav } = getDictionary(locale);
  const items: NavItem[] = [];
  if (withHome) items.push({ key: "home", href: homePath(locale), label: nav.home });
  if (!cms) return items;
  items.push({ key: "publications", href: indexHref(locale, {}, 1), label: nav.publications });
  items.push({ key: "learning-hub", href: learningHubPath(locale), label: nav.learningHub });
  items.push({ key: "events", href: eventsPath(locale), label: nav.events });
  items.push({ key: "about", href: aboutPath(locale), label: nav.about });
  return items;
}
/**
 * Footer "Jelajahi" list: Beranda, Publikasi, Learning Hub, Tentang, then
 * "Acara" and "Bergabung" (DECISIONS §2.27 request 5, answer 19) while the
 * CMS is on. Acara is a header item too since 2026-12-17, so it is taken out
 * of the header items and appended after Tentang: the footer order stays as
 * before and Acara shows once. Join is not a header item. The Join index
 * exists while the CMS is on (it shows its empty text without positions),
 * the form behind it opens only with the CMS switch.
 */
export function footerNav(locale: Locale, options: NavOptions): NavItem[] {
  const items = primaryNav(locale, options).filter((item) => item.key !== "events");
  if (options.cms) items.push({ key: "events", href: eventsPath(locale), label: getDictionary(locale).nav.events });
  if (options.cms) items.push({ key: "join", href: joinPath(locale), label: getDictionary(locale).nav.join });
  return items;
}
