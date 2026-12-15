"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Logo } from "@/components/brand/mahira";
import { ArrowIcon, CloseIcon, MenuIcon } from "@/components/ui/icons";
import type { NavItem } from "@/lib/site/navigation";

function LanguageSwitcher() {
  return (
    <div className="flex items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-[0.16em]">
      <span
        aria-current="true"
        className="border-b border-orange pb-0.5 text-white"
      >
        ID
      </span>
      <span aria-hidden="true" className="text-white/35">
        /
      </span>
      <span
        className="inline-flex items-baseline gap-1.5 text-white"
        lang="en"
        title="Versi Inggris segera hadir"
      >
        EN
        <span className="text-[0.5625rem] tracking-[0.1em] text-white">
          segera
        </span>
      </span>
    </div>
  );
}

/**
 * Homepage header. `items` (M8-01, DECISIONS §2.27 requests 5, 6, 8): the
 * menu from lib/site/navigation.ts `primaryNav`; every item opens a page,
 * never a section of the homepage. `current` marks the item of the page
 * shown (`aria-current="page"`). `cta` is the "Jelajahi publikasi" button.
 * Plain data, no server components inside, so this client component only
 * owns the mobile menu state.
 *
 * `account` (M5-02, DECISIONS §2.18 decision 13): the neutral "Akun" link to
 * `/id/account`, passed by the homepage only while accounts are on
 * (lib/auth/env.ts). Plain text and href so this client component imports
 * nothing from lib/auth; the link is a plain `<a>` (plan D2, §2.10).
 */
export function Header({
  items,
  current,
  cta,
  account,
}: {
  items: NavItem[];
  current?: NavItem["key"];
  cta: { href: string; label: string };
  account?: { href: string; label: string };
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
    <header className="on-dark sticky top-0 z-50 border-b border-white/15 bg-brand-500 text-white">
      <div className="container-editorial flex h-20 items-center justify-between gap-6">
        <Link
          className="shrink-0"
          href="/"
          onClick={closeMenu}
        >
          <Logo
            className="h-7 w-auto sm:h-8"
            priority
            tone="emblem"
          />
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-8 lg:flex"
        >
          {items.map((item) => (
            <a
              aria-current={item.key === current ? "page" : undefined}
              className="text-[0.8125rem] font-semibold text-white underline-offset-4 transition-colors hover:underline"
              data-nav-item={item.key}
              href={item.href}
              key={item.key}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-6 lg:flex">
          {account ? (
            <a
              className="text-[0.8125rem] font-semibold text-white underline-offset-4 transition-colors hover:underline"
              data-header-account
              href={account.href}
            >
              {account.label}
            </a>
          ) : null}
          <LanguageSwitcher />
          <a className="btn btn-light" href={cta.href}>
            {cta.label}
            <ArrowIcon className="h-3.5 w-3.5" />
          </a>
        </div>

        <button
          aria-controls="mobile-navigation"
          aria-expanded={open}
          aria-label={open ? "Tutup menu" : "Buka menu"}
          className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-white/35 px-3 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:border-white hover:bg-white/10 lg:hidden"
          onClick={() => setOpen((value) => !value)}
          ref={menuButtonRef}
          type="button"
        >
          {open ? (
            <CloseIcon className="h-4 w-4" />
          ) : (
            <MenuIcon className="h-4 w-4" />
          )}
          <span>{open ? "Tutup" : "Menu"}</span>
        </button>
      </div>

      {open ? (
        <div
          className="border-t border-white/15 bg-brand-500 lg:hidden"
          id="mobile-navigation"
        >
          <div className="container-editorial py-4">
            <nav aria-label="Navigasi seluler">
              <ul className="divide-y divide-white/15 border-y border-white/15">
                {items.map((item) => (
                  <li key={item.key}>
                    <a
                      aria-current={item.key === current ? "page" : undefined}
                      className="flex items-center justify-between py-4 text-base font-semibold text-white"
                      data-nav-item={item.key}
                      href={item.href}
                      onClick={closeMenu}
                    >
                      {item.label}
                      <ArrowIcon className="h-4 w-4 text-white/60" />
                    </a>
                  </li>
                ))}
                {account ? (
                  <li>
                    <a
                      className="flex items-center justify-between py-4 text-base font-semibold text-white"
                      data-header-account
                      href={account.href}
                      onClick={closeMenu}
                    >
                      {account.label}
                      <ArrowIcon className="h-4 w-4 text-white/60" />
                    </a>
                  </li>
                ) : null}
              </ul>
            </nav>
            <div className="mt-5 flex items-center justify-between gap-4">
              <LanguageSwitcher />
              <a
                className="btn btn-light"
                href={cta.href}
                onClick={closeMenu}
              >
                {cta.label}
                <ArrowIcon className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
