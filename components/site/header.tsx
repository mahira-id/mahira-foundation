"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/mahira";
import { ArrowIcon, CloseIcon, MenuIcon } from "@/components/ui/icons";
import { homePath, type Locale } from "@/lib/i18n/locales";
import type { NavItem } from "@/lib/site/navigation";

type HeaderLabels = {
  homeLink: string;
  nav: string;
  mobileNav: string;
  menu: string;
  close: string;
  openLabel: string;
  closeLabel: string;
};

const linkClass =
  "text-[0.8125rem] font-semibold text-ink decoration-brand-500 decoration-2 underline-offset-4 transition-colors hover:underline";
const currentClass = " border-b-2 border-brand-500 pb-0.5";

/**
 * The marks the integration and gate tests find the links by; the class
 * lists must not name them (ABUI1 counts the `data-header-about` token).
 */
function navMarks(key: NavItem["key"]): Record<string, string> {
  if (key === "publications") return { "data-header-publications": "" };
  if (key === "learning-hub") return { "data-header-learning-hub": "" };
  if (key === "about") return { "data-header-about": "" };
  return {};
}

/**
 * The one site header, for `/` and every `/{locale}/…` page (M8 header
 * refactor, Owner 2026-12-17 requests 3 and 4). Build it through
 * components/site/site-header.tsx, which reads the menu data and the
 * switcher target. This client component only owns the mobile menu state;
 * everything it shows arrives as plain props or as the server-rendered
 * `switcher` element.
 *
 * `items`: the menu from lib/site/navigation.ts `primaryNav`; every item
 * opens a page, never a section. `current` marks the item of the page shown
 * (`aria-current="page"`). There is no header button (the "Jelajahi
 * publikasi" CTA was removed, Owner 2026-12-16, item 8).
 *
 * `account` (M5-02, DECISIONS §2.18 decision 13): the neutral "Akun" /
 * "Account" link, passed only while accounts are on (lib/auth/env.ts). It
 * is a plain `<a>` (plan D2, §2.10: the client router must not store a
 * redirect of the account gate). The language switcher sits to its left.
 *
 * Desktop layout (Owner 2026-12-17 follow-up): logo left, the main menu
 * centred in the space between (`flex-1 justify-center`), switcher and
 * "Akun" right.
 *
 * Colours (Owner 2026-12-17, light header): white bar (`bg-white`), `ink`
 * body text, `brand-500` for the current-page and hover underline, and the
 * default (blue) focus ring; there is no `on-dark` class. The footer stays
 * dark.
 *
 * Logo: `MAHIRA_L_FLAT_2.svg` (the flat lockup in the SILVER_2 concept: the
 * mark and the MAHIRA wordmark, vertically centred, no "INDONESIA
 * DEVELOPMENT" line) on the white bar. The wordmark is `ink` (about 19:1)
 * and SHU1 checks it and the blue and green mark parts at 3:1; the orange
 * part of the mark is about 2.9:1 on white, a logotype part that carries no
 * information of its own (docs/design/BRAND-ASSETS.md §3). The image `alt`
 * and the link `aria-label` keep the full brand name.
 *
 * The logo goes to the homepage of the page locale (`homePath`: `/` or
 * `/en`, Owner 2026-12-17 request 5), so it needs no `hrefLang`.
 */
export function Header({
  locale,
  items,
  current,
  account,
  switcher,
  labels,
}: {
  locale: Locale;
  items: NavItem[];
  current?: NavItem["key"];
  account?: { href: string; label: string; current: boolean };
  switcher: ReactNode;
  labels: HeaderLabels;
}) {
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function closeMenu() {
    setOpen(false);
  }

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white text-ink">
      <div className="container-editorial flex h-20 items-center justify-between gap-4 lg:gap-6">
        <Link
          aria-label={labels.homeLink}
          className="shrink-0"
          href={homePath(locale)}
          onClick={closeMenu}
        >
          <Logo className="h-6 w-auto sm:h-8" priority tone="flat2" />
        </Link>
        {items.length > 0 ? (
          <nav aria-label={labels.nav} className="hidden uppercase flex-1 items-center justify-center gap-8 lg:flex" data-header-nav-center>
            {items.map((item) => (
              <Link
                aria-current={item.key === current ? "page" : undefined}
                className={`${linkClass}${item.key === current ? currentClass : ""}`}
                data-nav-item={item.key}
                href={item.href}
                key={item.key}
                {...navMarks(item.key)}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        ) : null}
        <div className={`hidden items-center uppercase gap-6 lg:flex${items.length > 0 ? "" : " ml-auto"}`}>
          {switcher}
          {account ? (
            <a
              aria-current={account.current ? "page" : undefined}
              className={`${linkClass}${account.current ? currentClass : ""}`}
              data-header-account
              href={account.href}
            >
              {account.label}
            </a>
          ) : null}
        </div>
        <button
          aria-controls="mobile-navigation"
          aria-expanded={open}
          aria-label={open ? labels.closeLabel : labels.openLabel}
          className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-sm border border-dark-silver px-3 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink hover:bg-silver lg:hidden"
          onClick={() => setOpen((value) => !value)}
          ref={menuButtonRef}
          type="button"
        >
          {open ? <CloseIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
          <span>{open ? labels.close : labels.menu}</span>
        </button>
      </div>
      {open ? (
        <div className="max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-line bg-white lg:hidden" id="mobile-navigation">
          <div className="container-editorial py-4">
            <nav aria-label={labels.mobileNav}>
              <ul className="divide-y divide-line border-y border-line">
                {items.map((item) => (
                  <li key={item.key}>
                    <Link
                      aria-current={item.key === current ? "page" : undefined}
                      className={`flex items-center justify-between py-4 text-base font-semibold text-ink${item.key === current ? " border-l-2 border-brand-500 pl-3" : ""}`}
                      data-nav-item={item.key}
                      href={item.href}
                      onClick={closeMenu}
                    >
                      {item.label}
                      <ArrowIcon className="h-4 w-4 text-muted" />
                    </Link>
                  </li>
                ))}
                {account ? (
                  <li>
                    <a
                      aria-current={account.current ? "page" : undefined}
                      className={`flex items-center justify-between py-4 text-base font-semibold text-ink${account.current ? " border-l-2 border-brand-500 pl-3" : ""}`}
                      data-header-account
                      href={account.href}
                      onClick={closeMenu}
                    >
                      {account.label}
                      <ArrowIcon className="h-4 w-4 text-muted" />
                    </a>
                  </li>
                ) : null}
              </ul>
            </nav>
            <div className="mt-5">{switcher}</div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
