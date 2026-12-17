import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Footer } from "../../components/site/footer";
import { dictionaries } from "../../lib/i18n/dictionaries";
import { footerNav } from "../../lib/site/navigation";
/**
 * Site footer of the homepage and of the `/{locale}/…` pages (M8-01, DECISIONS
 * §2.27, Owner answer 2 of 2026-12-16). No database, no env.
 */
const ROOT = path.resolve(import.meta.dirname, "..", "..");
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), "utf8");
function render(locale: "id" | "en", home = false, about = true): string {
  const items = footerNav(locale, { cms: true, aboutHref: about ? `/${locale}/about` : null, withHome: true });
  return renderToStaticMarkup(createElement(Footer, { items, locale, home }));
}
describe("components/site/footer.tsx", () => {
  test("FTU1 both dictionaries have the same footer keys, all non-empty; the Indonesian texts are the former homepage copy", () => {
    assert.deepEqual(Object.keys(dictionaries.id.footer).sort(), Object.keys(dictionaries.en.footer).sort());
    for (const locale of ["id", "en"] as const) {
      for (const [key, value] of Object.entries(dictionaries[locale].footer)) assert.notEqual(value.trim(), "", `${locale}.${key}`);
    }
    assert.equal(dictionaries.id.footer.explore, "Jelajahi");
    assert.equal(dictionaries.id.footer.backToTop, "Kembali ke atas");
    assert.equal(dictionaries.id.footer.motto, "Riset · Kebijakan · Pembelajaran");
    assert.equal(dictionaries.id.footer.copyright, "© 2026 Mahira Indonesia Development. Seluruh hak cipta.");
  });
  test("FTU2 the locale footer is in its locale: labels, same-locale links, privacy link, no language note", () => {
    const id = render("id");
    assert.match(id, /data-site-footer="id"/);
    assert.match(id, /href="\/id\/publications"[^>]*>Publikasi</);
    assert.match(id, /href="\/id\/about"[^>]*>Tentang</);
    assert.match(id, /data-footer-privacy[^>]*href="\/id\/privacy"|href="\/id\/privacy"[^>]*data-footer-privacy/);
    const en = render("en");
    assert.match(en, /data-site-footer="en"/);
    assert.match(en, /aria-label="Explore"/);
    assert.match(en, /href="\/en\/publications"[^>]*>Publications</);
    assert.match(en, /href="\/en\/learning-hub"[^>]*>Learning Hub</);
    assert.match(en, /href="\/en\/about"[^>]*>About</);
    assert.match(en, /href="\/en\/privacy"/);
    assert.match(en, /All rights reserved/);
    assert.equal(en.includes("Jelajahi"), false, "no Indonesian label on an English page");
    for (const html of [id, en]) assert.equal(html.includes("segera"), false, "the language note is homepage-only");
  });
  test("FTU6 M8-02: the locale footer links to Acara / Events in its own locale, after the header items; the CMS-off footer has no Events link", () => {
    assert.match(render("id"), /href="\/id\/events"[^>]*>Acara</);
    const en = render("en");
    assert.match(en, /href="\/en\/events"[^>]*>Events</);
    assert.equal(en.includes("/id/events"), false, "no Indonesian Events link on an English page");
    assert.equal(en.indexOf('data-nav-item="events"') > en.indexOf('data-nav-item="about"'), true, "Events comes after About");
    const off = renderToStaticMarkup(createElement(Footer, { items: footerNav("en", { cms: false, aboutHref: null, withHome: true }), locale: "en" }));
    assert.equal(off.includes("events"), false, "CMS off: no Events link");
  });
  test("FTU7 M8-03: the locale footer links to Bergabung / Join in its own locale, after Acara / Events; the CMS-off footer has no Join link", () => {
    assert.match(render("id"), /href="\/id\/join"[^>]*>Bergabung</);
    const en = render("en");
    assert.match(en, /href="\/en\/join"[^>]*>Join</);
    assert.equal(en.includes("/id/join"), false, "no Indonesian Join link on an English page");
    assert.equal(en.indexOf('data-nav-item="join"') > en.indexOf('data-nav-item="events"'), true, "Join comes after Events");
    const off = renderToStaticMarkup(createElement(Footer, { items: footerNav("en", { cms: false, aboutHref: null, withHome: true }), locale: "en" }));
    assert.equal(off.includes("/join"), false, "CMS off: no Join link");
  });
  test("FTU3 DEC-005: the logo and the Home item open the homepage of the page locale (/ or /en since the English homepage), so no link needs hrefLang", () => {
    const en = render("en");
    assert.equal([...en.matchAll(/<a\s[^>]*href="\/en"[^>]*>/g)].length, 2, "logo and Home item");
    assert.equal(/<a\s[^>]*href="\/"/.test(en), false, "no link to the Indonesian homepage");
    const id = render("id");
    assert.equal([...id.matchAll(/<a\s[^>]*href="\/"[^>]*>/g)].length, 2, "logo and Beranda item");
    for (const html of [id, en]) assert.equal(/hrefLang/.test(html), false);
  });
  test("FTU4 the homepage footer keeps its in-page logo and top links and the language note, which links the other homepage without the 'segera' marker", () => {
    const html = render("id", true);
    assert.match(html, /href="#beranda"/);
    assert.match(html, /<a[^>]*href="\/en"[^>]*hrefLang="en"[^>]*>English<\/a>/);
    assert.equal(html.includes("segera"), false, "no English coming-soon marker (Owner 2026-12-17 request 5)");
    assert.equal(/href="\/"[^>]*><svg|href="\/" class="inline-block"/.test(html), false, "the homepage logo link stays on the page");
    const en = render("en", true);
    assert.match(en, /<a[^>]*href="\/"[^>]*hrefLang="id"[^>]*>Indonesia<\/a>/);
    assert.match(en, />Language</);
  });
  test("FTU5 the locale layout renders the footer; the homepage page uses the home variant; the old Learning Hub block is gone", () => {
    assert.match(read("app", "[locale]", "layout.tsx"), /<LocaleFooter locale=\{locale\} \/>/);
    assert.match(read("components", "site", "home-footer.tsx"), /<Footer home items=/);
    const page = read("app", "(site)", "page.tsx");
    assert.equal(/HomeLearningHub|home-learning-hub/.test(page), false);
    assert.equal(/data-home-learning-hub/.test(read("components", "home", "start-here-cards.tsx")), false);
  });
});
