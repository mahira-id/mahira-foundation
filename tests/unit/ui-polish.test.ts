import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChevronDownIcon, GridIcon, ListIcon } from "../../components/ui/icons";
import { SkeletonCard } from "../../components/ui/skeleton-card";
import { dictionaries } from "../../lib/i18n/dictionaries";

/**
 * UI polish of 2026-12-16 (Owner requests 1 to 9 of Part 3; DECISIONS §2.27,
 * addition of 2026-12-16). Source-level checks for the markup and layout
 * contracts that need a browser to see (those run in tests/e2e/layout.spec.ts).
 * No database, no env.
 */
const ROOT = path.resolve(import.meta.dirname, "..", "..");
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), "utf8");

describe("UI polish of 2026-12-16", () => {
  test("UIP1 the homepage skeleton cards of Mulai dari sini carry the Indonesian Segera Hadir label", () => {
    assert.equal(dictionaries.id.events.comingSoon, "Segera Hadir");
    const source = read("components", "home", "start-here-cards.tsx");
    assert.match(source, /<SkeletonCard aspect="aspect-\[4\/3\]" label=\{comingSoon\} \/>/);
    // Since /en (Owner 2026-12-17 request 5) the word follows the homepage locale: Segera Hadir on /, Coming Soon on /en.
    assert.match(source, /comingSoon = getDictionary\(locale\)\.events\.comingSoon/);
    const html = renderToStaticMarkup(createElement(SkeletonCard, { aspect: "aspect-[4/3]", label: "Segera Hadir" }));
    assert.match(html, /items-center justify-center/, "the label is centred in the media area");
    assert.match(html, /aria-hidden="true"/, "the card stays decorative");
    assert.match(html, />Segera Hadir</);
  });

  test("UIP2 the view toggle sits in the filter row (IndexFilters viewToggle), not in a row of its own, and keeps its links", () => {
    const filters = read("components", "publication", "index-filters.tsx");
    assert.match(filters, /viewToggle\?: ReactNode/);
    assert.match(filters, /\{viewToggle \? <div className="lg:ml-auto">\{viewToggle\}<\/div> : null\}/);
    const page = read("app", "[locale]", "publications", "page.tsx");
    assert.match(page, /viewToggle=\{plan\.state === "list" \? <ViewToggle /);
    assert.equal((page.match(/<ViewToggle /g) ?? []).length, 1, "one toggle");
    const toggle = read("components", "publication", "view-toggle.tsx");
    assert.match(toggle, /<Link/, "plain links, no JavaScript needed");
    assert.match(toggle, /indexHref\(locale, filters, page, "grid"\)/, "keeps ?view=grid");
  });

  test("UIP3 the selects draw their own chevron inside the right padding (appearance-none), one pattern for all", () => {
    const filters = read("components", "publication", "index-filters.tsx");
    assert.equal((filters.match(/<select/g) ?? []).length, 1, "one select markup, rendered per filter");
    const select = /<select\s[\s\S]*?className="([^"]+)"/.exec(filters)?.[1] ?? "";
    for (const token of ["appearance-none", "pr-10", "w-full"]) assert.equal(select.split(" ").includes(token), true, `select class ${token}`);
    assert.match(filters, /<ChevronDownIcon className="pointer-events-none absolute right-3/);
    assert.equal(/<select/.test(read("components", "join", "opportunity-grid.tsx")), false);
  });

  test("UIP4 the count sits directly above the list: its own paragraph, no divider between it and the rows", () => {
    const page = read("app", "[locale]", "publications", "page.tsx");
    assert.match(page, /<p aria-live="polite" className="mt-8 text-sm font-semibold text-muted" data-index-count>/);
    assert.equal(/justify-between/.test(page), false, "the count no longer shares a row with the toggle");
    assert.equal(/border-t/.test(read("components", "publication", "publication-list.tsx")), false, "no rule between the count and the first row");
  });

  test("UIP5 the footer sticks to the bottom: column-flex body and a footer with mt-auto (locale layout and the global not-found page)", () => {
    assert.match(read("app", "[locale]", "layout.tsx"), /<body className="flex min-h-full flex-col /);
    assert.match(read("app", "global-not-found.tsx"), /<body className="flex min-h-full flex-col /);
    assert.match(read("components", "site", "footer.tsx"), /<footer className="on-dark mt-auto /);
  });

  test("UIP6 the toggle icons are inline SVG, decorative, and sit before the labels", () => {
    for (const Icon of [ListIcon, GridIcon, ChevronDownIcon]) {
      const html = renderToStaticMarkup(createElement(Icon, { className: "h-4 w-4" }));
      assert.match(html, /^<svg[^>]*aria-hidden="true"[^>]*focusable="false"/);
    }
    const toggle = read("components", "publication", "view-toggle.tsx");
    assert.equal(toggle.indexOf("<GridIcon") < toggle.indexOf("{option.label}"), true, "icon before the label");
    assert.equal(toggle.indexOf("<ListIcon") < toggle.indexOf("{option.label}"), true, "icon before the label");
  });

  test("UIP7 the privacy page keeps one divider per section: no item-level rules, one reading width", () => {
    const source = read("app", "[locale]", "privacy", "page.tsx");
    assert.equal(/divide-y|divide-line/.test(source), false, "no divider between items");
    assert.equal((source.match(/border-t/g) ?? []).length, 1, "the section rule is the only top rule");
    assert.equal(/border-y|border-b/.test(source), false);
    assert.deepEqual(source.match(/max-w-\w+/g), ["max-w-3xl"], "one width, max-w-3xl, set on the column");
  });

  test("UIP8 the site header has no Jelajahi publikasi button; the homepage body keeps its own links", () => {
    for (const file of ["header.tsx", "site-header.tsx"]) {
      const source = read("components", "site", file);
      assert.equal(/\bcta\b/.test(source.replace(/\/\*[\s\S]*?\*\//g, "")), false, `${file}: no cta prop`);
      assert.equal(source.includes("btn btn-light"), false, `${file}: no light button`);
    }
    assert.equal(/label: "Jelajahi publikasi"/.test(read("components", "site", "site-header.tsx")), false);
    // The homepage sections moved to components/home/homepage.tsx with the copy in lib/landing-content.ts (/en, Owner 2026-12-17 request 5).
    assert.equal(read("lib", "landing-content.ts").includes('exploreCta: "Jelajahi publikasi"'), true, "the in-page links stay");
    assert.match(read("components", "home", "homepage.tsx"), /href="#publikasi">\s*\{copy\.hero\.exploreCta\}/);
  });

  test("UIP9 the global not-found page renders the Indonesian site footer after main (the page is declared lang id)", () => {
    const source = read("app", "global-not-found.tsx");
    assert.match(source, /<html lang="id"/);
    assert.match(source, /<\/main>\s*<Footer items=\{footerNav\("id", \{ cms: withIndex, aboutHref: null, withHome: true \}\)\} locale="id" \/>/);
  });
});
