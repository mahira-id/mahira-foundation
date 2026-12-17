import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SectionHeader } from "../../components/home/section-header";
import { Header } from "../../components/site/header";
import { LanguageSwitcher } from "../../components/site/language-switcher";
import { getDictionary } from "../../lib/i18n/dictionaries";
import type { Locale } from "../../lib/i18n/locales";
import { homeCopy } from "../../lib/landing-content";
import { primaryNav, type NavKey } from "../../lib/site/navigation";

/**
 * The one site header of `/` and the `/{locale}/…` pages, the homepage
 * section headers and the removed "Bidang kerja" block (Owner 2026-12-17,
 * requests 1 to 4). No database, no env.
 */
const ROOT = path.resolve(import.meta.dirname, "..", "..");
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), "utf8");

function renderHeader(locale: Locale, current: NavKey, options: { account?: boolean; unavailable?: boolean } = {}): string {
  const dictionary = getDictionary(locale);
  const items = primaryNav(locale, { cms: true, withHome: true });
  return renderToStaticMarkup(
    createElement(Header, {
      account: options.account === false ? undefined : { href: `/${locale}/account`, label: dictionary.account.navLabel, current: false },
      current,
      items,
      labels: {
        homeLink: dictionary.homeLinkLabel,
        nav: dictionary.nav.label,
        mobileNav: dictionary.menu.navLabel,
        menu: dictionary.menu.open,
        close: dictionary.menu.close,
        openLabel: dictionary.menu.openLabel,
        closeLabel: dictionary.menu.closeLabel,
      },
      locale,
      switcher: createElement(LanguageSwitcher, {
        locale,
        otherHref: locale === "id" ? "/en/publications" : "/",
        otherTitle: options.unavailable ? dictionary.detail.unavailable : undefined,
      }),
    }),
  );
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? sourceFiles(full) : full.endsWith(".tsx") ? [full] : [];
  });
}

describe("components/site/header.tsx and site-header.tsx", () => {
  test("SHU1 the logo is the landscape silver lockup, not the emblem, and reads on the header blue (WCAG 1.4.11, 3:1)", () => {
    for (const locale of ["id", "en"] as const) {
      const html = renderHeader(locale, "home");
      assert.match(html, /src="\/logo\/MAHIRA_L_SILVER_2\.svg"/);
      assert.equal(html.includes("M_MAHIRA"), false, "no emblem logo");
    }
    const svg = read("public", "logo", "MAHIRA_L_SILVER_2.svg");
    const fill = /fill[=:]\s*"?(#[0-9A-Fa-f]{6})/.exec(svg)?.[1];
    const background = /--color-brand-500:\s*(#[0-9a-fA-F]{6})/.exec(read("app", "globals.css"))?.[1];
    assert.ok(fill && background, "logo fill and header background found");
    const [light, dark] = [luminance(fill), luminance(background)].sort((a, b) => b - a);
    const ratio = (light + 0.05) / (dark + 0.05);
    assert.equal(ratio >= 3, true, `contrast ${ratio.toFixed(2)}:1`);
    assert.match(read("components", "site", "header.tsx"), /className="on-dark sticky top-0 z-50 border-b border-white\/15 bg-brand-500 /);
  });
  test("SHU2 the language switcher sits before the account link, in the desktop bar and the mobile panel source", () => {
    for (const locale of ["id", "en"] as const) {
      const html = renderHeader(locale, "home");
      const label = getDictionary(locale).languageSwitcherLabel;
      assert.equal(html.indexOf(`aria-label="${label}"`) !== -1 && html.indexOf(`aria-label="${label}"`) < html.indexOf("data-header-account"), true, `${locale}: switcher before account`);
    }
    const source = read("components", "site", "header.tsx");
    assert.equal(source.indexOf("{switcher}") < source.indexOf("data-header-account"), true, "desktop: switcher first");
    assert.equal(source.lastIndexOf("{switcher}") > source.lastIndexOf("data-header-account"), true, "mobile panel: switcher after the list");
  });
  test("SHU3 labels and links follow the page locale; aria-current marks the page; the logo and Home of an English page open /en", () => {
    const id = renderHeader("id", "publications");
    assert.match(id, /aria-label="Navigasi utama"/);
    assert.match(id, /aria-label="Buka menu"/);
    assert.match(id.match(/<a\b[^>]*data-nav-item="publications"[^>]*>/)?.[0] ?? "", /aria-current="page"/);
    assert.equal((id.match(/aria-current="page"/g) ?? []).length, 1);
    assert.equal(/hrefLang="id"/.test(id), false, "the Indonesian page needs no hrefLang");
    const en = renderHeader("en", "learning-hub");
    assert.match(en, /aria-label="Main navigation"/);
    assert.match(en, /aria-label="Open menu"/);
    const anchor = (html: string, marker: string) => html.match(new RegExp(`<a\\b[^>]*${marker}[^>]*>`))?.[0] ?? "";
    assert.match(anchor(en, 'data-nav-item="learning-hub"'), /aria-current="page"/);
    assert.match(anchor(en, 'data-nav-item="publications"'), /href="\/en\/publications"/);
    assert.match(anchor(en, 'aria-label="Mahira Indonesia Development home"'), /href="\/en"/);
    assert.match(anchor(en, 'data-nav-item="home"'), /href="\/en"/);
    assert.equal(/hrefLang="id"/.test(en.replace(/<nav aria-label="Choose language"[\s\S]*?<\/nav>/g, "")), false, "only the switcher links Indonesian");
    assert.match(anchor(id, 'aria-label="Beranda Mahira Indonesia Development"'), /href="\/"/);
    assert.match(anchor(id, 'data-nav-item="home"'), /href="\/"/);
    assert.match(en, />Account</);
    assert.equal(en.includes("Akun"), false);
  });
  test("SHU4 the mobile menu is a button with aria-controls and aria-expanded; the panel and Escape handling are in the source", () => {
    const html = renderHeader("id", "home");
    assert.match(html, /<button[^>]*aria-controls="mobile-navigation"[^>]*aria-expanded="false"/);
    assert.equal(html.includes('id="mobile-navigation"'), false, "closed by default");
    const source = read("components", "site", "header.tsx");
    assert.match(source, /event\.key === "Escape"/);
    assert.match(source, /max-h-\[calc\(100dvh-5rem\)\] overflow-y-auto/, "a tall menu scrolls at 320 px and small heights");
  });
  test("SHU5 the switcher keeps the unavailable note in the title and for screen readers", () => {
    const html = renderHeader("en", "publications", { unavailable: true });
    const note = getDictionary("en").detail.unavailable;
    assert.equal(html.includes(`title="${note}"`), true);
    assert.equal(html.includes(`(${note})`), true);
    assert.equal(renderHeader("en", "publications").includes("title="), false, "no note without the flag");
  });
  test("SHU6 one shared header: every page file uses SiteHeader, none keeps the old header files; the dictionaries carry the menu labels", () => {
    for (const gone of ["locale-header.tsx", "home-header.tsx", "header-about-link.tsx"]) {
      assert.throws(() => read("components", "site", gone), `${gone} is removed`);
    }
    const files = [...sourceFiles(path.join(ROOT, "app")), ...sourceFiles(path.join(ROOT, "components"))];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      assert.equal(/LocaleHeader|HomeHeader|AboutNavLink/.test(source), false, `${path.relative(ROOT, file)} names an old header`);
    }
    assert.match(read("components", "home", "homepage.tsx"), /<SiteHeader current="home" locale=\{locale\} switcher=\{\{ href: homePath\(otherLocale\(locale\)\), unavailable: false \}\} \/>/);
    assert.match(read("app", "(site)", "page.tsx"), /<Homepage locale="id" \/>/);
    assert.match(read("app", "(site-en)", "en", "page.tsx"), /<Homepage locale="en" \/>/);
    for (const page of ["publications/page.tsx", "learning-hub/page.tsx", "about/page.tsx", "privacy/page.tsx", "not-found.tsx"]) {
      assert.match(read("app", "[locale]", ...page.split("/")), /<SiteHeader/, page);
    }
    assert.match(read("components", "account", "page-frame.tsx"), /<SiteHeader/);
    assert.match(read("app", "[locale]", "about", "page.tsx"), /current="about"/);
    assert.deepEqual(Object.keys(getDictionary("id").menu).sort(), Object.keys(getDictionary("en").menu).sort());
  });
});

describe("homepage sections (Owner 2026-12-17, requests 1 and 2)", () => {
  test("SHU7 the homepage has no Bidang kerja block and no topic read; topics stay publication metadata", () => {
    const page = read("components", "home", "homepage.tsx");
    for (const text of ['id="topik"', "topik-heading", "TopicIndex", "plan.topics", "label=\"Bidang kerja\""]) {
      assert.equal(page.includes(text), false, text);
    }
    assert.throws(() => read("components", "home", "topic-index.tsx"));
    assert.equal(/findActiveTopics|toHomeTopics/.test(read("lib", "cms", "public-content.ts")), false);
    assert.equal(read("components", "home", "home-publication-rows.tsx").includes("topicName"), true, "the primary topic label of a row stays");
  });
  test("SHU8 the eyebrow sits above the headline in the Publications and About sections, like Mulai dari sini", () => {
    const html = renderToStaticMarkup(createElement(SectionHeader, { id: "x", label: "Publikasi", title: "Judul" }));
    assert.equal(html.indexOf("Publikasi") < html.indexOf("<h2"), true);
    assert.equal(html.includes("lg:col-span-3"), false, "the eyebrow no longer has its own column");
    const page = read("components", "home", "homepage.tsx");
    assert.equal(page.indexOf(">{copy.about.label}</p>") !== -1 && page.indexOf(">{copy.about.label}</p>") < page.indexOf('id="tentang-heading"'), true);
    assert.equal(page.indexOf(">{copy.start.label}</p>") !== -1 && page.indexOf(">{copy.start.label}</p>") < page.indexOf('id="bergabung-heading"'), true);
    assert.equal(homeCopy.id.about.label, "Tentang");
    assert.equal(homeCopy.id.start.label, "Mulai dari sini");
    assert.equal(page.includes("lg:col-start-4"), false, "the notices no longer sit in an offset column");
  });
});

describe("header and About follow-up (Owner 2026-12-17)", () => {
  test("SHU9 the main menu sits in the centre of the desktop bar, apart from the switcher and Akun on the right", () => {
    const html = renderHeader("id", "home");
    const nav = html.match(/<nav aria-label="Navigasi utama"[^>]*>/)?.[0] ?? "";
    assert.match(nav, /flex-1/);
    assert.match(nav, /justify-center/);
    assert.equal(nav.includes("ml-auto"), false, "the menu is not pushed to the right");
    const navEnd = html.indexOf("</nav>", html.indexOf('aria-label="Navigasi utama"'));
    assert.equal(navEnd < html.indexOf("data-header-account"), true, "Akun sits outside and after the centred menu");
  });
  test("SHU10 'Tentang' is a permanent header item: no request-time About read or Suspense in the header and footers", () => {
    for (const file of ["site-header.tsx", "site-header-bar.tsx", "locale-footer.tsx", "home-footer.tsx"]) {
      const source = read("components", "site", file);
      for (const banned of ["getAboutHref", "Suspense", "connection("]) {
        assert.equal(source.includes(banned), false, `${file} uses ${banned}`);
      }
    }
    for (const locale of ["id", "en"] as const) {
      const html = renderHeader(locale, "home");
      assert.match(html, new RegExp(`<a\\b(?=[^>]*data-header-about)[^>]*href="/${locale}/about"`), `${locale}: About link`);
    }
  });
  test("SHU11 About and guide sections: the label (eyebrow) sits directly above the H2 in one column", () => {
    const source = read("components", "content", "structured-sections.tsx");
    const section = source.slice(source.indexOf("export function Section"));
    assert.equal(section.includes("lg:col-span-3"), false, "no separate label column");
    assert.equal(section.indexOf('attr("label")') < section.indexOf("<h2"), true, "label before the heading");
  });
});
