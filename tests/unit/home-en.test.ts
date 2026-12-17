import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeroCover } from "../../components/home/hero-cover";
import { HomePublicationRows } from "../../components/home/home-publication-rows";
import { Footer } from "../../components/site/footer";
import type { HomePublication } from "../../lib/home/homepage-view";
import { homePath } from "../../lib/i18n/locales";
import { homeCopy, type HomeCopy } from "../../lib/landing-content";
import { footerNav, primaryNav } from "../../lib/site/navigation";
import { config } from "../../proxy";

/**
 * The English homepage `/en` (Owner 2026-12-17 request 5; the 2026-12-16
 * English-homepage answers): its route and root layout, the copy of both
 * homepages, locale-correct links of the homepage blocks, the language note
 * without "segera", and the CMS gate leaving `/en` alone. No database, no env.
 */
const ROOT = path.resolve(import.meta.dirname, "..", "..");
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), "utf8");

/** Every string leaf of the copy, by its key path. */
function leaves(value: unknown, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value === "string") out.set(prefix, value);
  else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) for (const [k, v] of leaves(child, `${prefix}.${key}`)) out.set(k, v);
  }
  return out;
}

function row(overrides: Partial<HomePublication> = {}): HomePublication {
  return {
    slug: "clean-water",
    title: "Clean water",
    summary: "",
    typeName: "Policy brief",
    topicName: "Water",
    authorNames: "",
    accessLevel: "public",
    publishedAt: "2026-11-02T00:00:00.000Z",
    dateLabel: "02 Nov 2026",
    year: "2026",
    cover: null,
    ...overrides,
  };
}

describe("English homepage /en", () => {
  test("HEN1 routes: /en is app/(site-en)/en/page.tsx under its own root layout with lang en; / keeps lang id; no page at app/[locale] (bare /id stays 404)", () => {
    const layout = read("app", "(site-en)", "layout.tsx");
    assert.match(layout, /<html lang="en"/);
    assert.match(layout, /^import "\.\.\/globals\.css";$/m);
    assert.match(layout, /<VercelObservability \/>/);
    assert.match(layout, /getDictionary\("en"\)\.skipLink/);
    assert.match(read("app", "(site)", "layout.tsx"), /<html lang=\{DEFAULT_LOCALE\}/);
    assert.match(read("app", "(site-en)", "en", "page.tsx"), /homeMetadata\("en"\)/);
    assert.match(read("app", "(site)", "page.tsx"), /homeMetadata\("id"\)/);
    assert.equal(existsSync(path.join(ROOT, "app", "[locale]", "page.tsx")), false, "no /{locale} page: /id stays 404");
    assert.equal(homePath("id"), "/");
    assert.equal(homePath("en"), "/en");
  });

  test("HEN2 proxy.ts does not match / or /en, so both homepages answer without the CMS gate (CMS off: static copy, empty notice)", () => {
    for (const page of ["/", "/en"]) {
      const matched = config.matcher.filter((entry) => {
        const base = entry.replace(/\/:path\*$/, "");
        return page === base || page.startsWith(`${base}/`);
      });
      assert.deepEqual(matched, [], `${page} is matched by ${matched.join(", ")}`);
    }
  });

  test("HEN3 copy: both locales have the same keys, nothing empty, the same principle numbers; the English copy has no Indonesian sentence of /", () => {
    const id = leaves(homeCopy.id);
    const en = leaves(homeCopy.en);
    assert.deepEqual([...en.keys()].sort(), [...id.keys()].sort());
    for (const [key, value] of en) assert.notEqual(value.trim(), "", `en${key}`);
    assert.deepEqual(homeCopy.en.about.principles.map((p) => p.index), homeCopy.id.about.principles.map((p) => p.index));
    const shared = new Set(["hero.eyebrow", "hero.title.highlight"].map((key) => `.${key}`));
    for (const [key, value] of en) {
      if (!shared.has(key) && !key.endsWith(".index")) assert.notEqual(value, id.get(key), `en${key} is still the Indonesian text`);
    }
    const typeLink = (copy: HomeCopy) => copy.publications.typeLink.includes("{type}");
    assert.equal(typeLink(homeCopy.id) && typeLink(homeCopy.en), true);
  });

  test("HEN4 the homepage blocks follow the locale: English rows link /en/publications/…, the type link and access badge are English; the hero cover is English", () => {
    const tab = { slug: "policy-brief", name: "Policy briefs", items: [row()] };
    const en = renderToStaticMarkup(createElement(HomePublicationRows, { tab, locale: "en" }));
    assert.match(en, /href="\/en\/publications\/clean-water"/);
    assert.match(en, /href="\/en\/publications\?type=policy-brief"[^>]*>See all Policy briefs/);
    assert.match(en, /Public access/);
    assert.equal(/\/id\/publications|Lihat semua|Akses publik/.test(en), false, "no Indonesian link or text");
    const id = renderToStaticMarkup(createElement(HomePublicationRows, { tab, locale: "id" }));
    assert.match(id, /href="\/id\/publications\/clean-water"/);
    assert.match(id, />Lihat semua Policy briefs/);
    const cover = renderToStaticMarkup(createElement(HeroCover, { lead: row(), locale: "en" }));
    assert.match(cover, /Mahira · Publications/);
    assert.match(cover, /Latest publication · 2026/);
    assert.match(renderToStaticMarkup(createElement(HeroCover, { lead: null })), /Mahira · Publikasi/);
  });

  test("HEN5 no 'segera' marker: the homepage footers carry a working language note (/ ↔ /en); Home and the logo open the locale's homepage", () => {
    for (const [locale, other, otherHref] of [
      ["id", "en", "/en"],
      ["en", "id", "/"],
    ] as const) {
      const items = footerNav(locale, { cms: true, aboutHref: null, withHome: true });
      const html = renderToStaticMarkup(createElement(Footer, { home: true, items, locale }));
      assert.equal(/segera|soon/i.test(html), false, `${locale}: no coming-soon marker`);
      const note = html.match(/<div[^>]*data-footer-language[^>]*>[\s\S]*?<\/div>/)?.[0] ?? "";
      assert.match(note, new RegExp(`<a[^>]*href="${otherHref}"[^>]*hrefLang="${other}"[^>]*lang="${other}"`), `${locale}: link to the other homepage`);
      assert.match(note, new RegExp(`aria-current="true"[^>]*lang="${locale}"`), `${locale}: current language marked`);
      assert.match(note, locale === "id" ? />Bahasa</ : />Language</);
      assert.equal(primaryNav(locale, { cms: false, aboutHref: null, withHome: true })[0]?.href, homePath(locale));
    }
    const enPage = renderToStaticMarkup(createElement(Footer, { items: footerNav("en", { cms: true, aboutHref: null, withHome: true }), locale: "en" }));
    assert.match(enPage, /aria-label="Mahira Indonesia Development home"[^>]*href="\/en"|href="\/en"[^>]*aria-label="Mahira Indonesia Development home"/);
    assert.equal(enPage.includes("data-footer-language"), false, "the language note is homepage-only");
  });

  test("HEN6 the homepage switcher links the other homepage, never a publication index; the global 404 links each homepage in its section", () => {
    assert.match(read("components", "home", "homepage.tsx"), /switcher=\{\{ href: homePath\(otherLocale\(locale\)\), unavailable: false \}\}/);
    assert.match(read("app", "global-not-found.tsx"), /href=\{homePath\(locale\)\}/);
  });
});
