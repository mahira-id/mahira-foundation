import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { footerNav, primaryNav } from "../../lib/site/navigation";

/**
 * Header and footer menu items (M8-01, DECISIONS §2.27 requests 5, 6, 8).
 * No database, no env.
 */
describe("lib/site/navigation.ts", () => {
  test("NVU1 CMS off: only Beranda (on /), nothing without withHome; About ignored", () => {
    assert.deepEqual(primaryNav("id", { cms: false, aboutHref: null, withHome: true }), [{ key: "home", href: "/", label: "Beranda" }]);
    assert.deepEqual(primaryNav("id", { cms: false, aboutHref: "/id/about", withHome: true }).map((item) => item.key), ["home"]);
    assert.deepEqual(primaryNav("en", { cms: false, aboutHref: null }), []);
  });

  test("NVU2 CMS on without About: Beranda, Publikasi, Learning Hub (also without any content)", () => {
    assert.deepEqual(primaryNav("id", { cms: true, aboutHref: null, withHome: true }), [
      { key: "home", href: "/", label: "Beranda" },
      { key: "publications", href: "/id/publications", label: "Publikasi" },
      { key: "learning-hub", href: "/id/learning-hub", label: "Learning Hub" },
    ]);
  });

  test("NVU3 CMS on with About: four items in order; footer = header items + Acara + Bergabung (never in the header)", () => {
    const items = primaryNav("id", { cms: true, aboutHref: "/id/about", withHome: true });
    assert.deepEqual(items.map((item) => [item.key, item.href, item.label]), [
      ["home", "/", "Beranda"],
      ["publications", "/id/publications", "Publikasi"],
      ["learning-hub", "/id/learning-hub", "Learning Hub"],
      ["about", "/id/about", "Tentang"],
    ]);
    assert.deepEqual(footerNav("id", { cms: true, aboutHref: "/id/about", withHome: true }), [...items, { key: "events", href: "/id/events", label: "Acara" }, { key: "join", href: "/id/join", label: "Bergabung" }]);
    assert.equal(items.some((item) => item.key === "events" || item.key === "join"), false, "Acara and Bergabung are not header items");
    assert.deepEqual(footerNav("en", { cms: true, aboutHref: null }).map((item) => [item.key, item.href, item.label]).slice(-2), [["events", "/en/events", "Events"], ["join", "/en/join", "Join"]]);
    assert.equal(footerNav("id", { cms: false, aboutHref: null, withHome: true }).some((item) => item.key === "events" || item.key === "join"), false, "CMS off: no Acara or Bergabung link");
    assert.deepEqual(
      primaryNav("en", { cms: true, aboutHref: "/en/about" }).map((item) => item.label),
      ["Publications", "Learning Hub", "About"],
    );
  });

  test("NVU4 every href opens a page: no `#` anywhere; EN items start with /en/", () => {
    for (const locale of ["id", "en"] as const) {
      for (const withHome of [true, false]) {
        for (const cms of [true, false]) {
          for (const item of primaryNav(locale, { cms, aboutHref: cms ? `/${locale}/about` : null, withHome })) {
            assert.equal(item.href.includes("#"), false, `${locale} ${item.key}: ${item.href}`);
          }
        }
      }
    }
    for (const item of primaryNav("en", { cms: true, aboutHref: "/en/about" })) {
      assert.equal(item.href.startsWith("/en/"), true, `${item.key}: ${item.href}`);
    }
  });
});
