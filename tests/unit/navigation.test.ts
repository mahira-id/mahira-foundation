import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { footerNav, primaryNav } from "../../lib/site/navigation";

/**
 * Header and footer menu items (M8-01, DECISIONS §2.27 requests 5, 6, 8;
 * "Tentang" permanent since the Owner's 2026-12-17 follow-up). No database,
 * no env.
 */
describe("lib/site/navigation.ts", () => {
  test("NVU1 CMS off: only Beranda (on /), nothing without withHome", () => {
    assert.deepEqual(primaryNav("id", { cms: false, withHome: true }), [{ key: "home", href: "/", label: "Beranda" }]);
    assert.deepEqual(primaryNav("en", { cms: false }), []);
  });

  test("NVU2 CMS on: Beranda, Publikasi, Learning Hub, Tentang in order, also without any content (Tentang is permanent)", () => {
    assert.deepEqual(primaryNav("id", { cms: true, withHome: true }), [
      { key: "home", href: "/", label: "Beranda" },
      { key: "publications", href: "/id/publications", label: "Publikasi" },
      { key: "learning-hub", href: "/id/learning-hub", label: "Learning Hub" },
      { key: "about", href: "/id/about", label: "Tentang" },
    ]);
  });

  test("NVU3 footer = header items + Acara + Bergabung (never in the header); EN labels", () => {
    const items = primaryNav("id", { cms: true, withHome: true });
    assert.deepEqual(footerNav("id", { cms: true, withHome: true }), [...items, { key: "events", href: "/id/events", label: "Acara" }, { key: "join", href: "/id/join", label: "Bergabung" }]);
    assert.equal(items.some((item) => item.key === "events" || item.key === "join"), false, "Acara and Bergabung are not header items");
    assert.deepEqual(footerNav("en", { cms: true }).map((item) => [item.key, item.href, item.label]).slice(-2), [["events", "/en/events", "Events"], ["join", "/en/join", "Join"]]);
    assert.equal(footerNav("id", { cms: false, withHome: true }).some((item) => item.key === "events" || item.key === "join"), false, "CMS off: no Acara or Bergabung link");
    assert.deepEqual(
      primaryNav("en", { cms: true }).map((item) => [item.label, item.href]),
      [
        ["Publications", "/en/publications"],
        ["Learning Hub", "/en/learning-hub"],
        ["About", "/en/about"],
      ],
    );
  });

  test("NVU4 every href opens a page: no `#` anywhere; EN items start with /en/", () => {
    for (const locale of ["id", "en"] as const) {
      for (const withHome of [true, false]) {
        for (const cms of [true, false]) {
          for (const item of primaryNav(locale, { cms, withHome })) {
            assert.equal(item.href.includes("#"), false, `${locale} ${item.key}: ${item.href}`);
          }
        }
      }
    }
    for (const item of primaryNav("en", { cms: true })) {
      assert.equal(item.href.startsWith("/en/"), true, `${item.key}: ${item.href}`);
    }
  });
});
