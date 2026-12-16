import { expect, test } from "@playwright/test";

import { TEXT, facts, fileLink } from "./support";

/**
 * Public reader (M4-01, TEST-PLAN §7 "Public reader"): the index, the search,
 * the detail page in both locales and the public download. Fixtures
 * `fixture-test-e2e-*` (scripts/test-e2e.ts); desktop only, the layout
 * differences of the mobile project are covered by a11y.spec.ts.
 */
test.describe("reader", () => {
  test.skip(({ isMobile }) => isMobile, "flows run on the desktop project");

  test("R1 the index lists the published fixture, in both locales, and its link opens the detail page", async ({ page }) => {
    const { pub, enPub } = facts();
    await page.goto("/id/publications");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const link = page.getByRole("link", { name: pub.title });
    await expect(link.first()).toBeVisible();
    await Promise.all([page.waitForURL(`**/id/publications/${pub.slug}`), link.first().click()]);
    await expect(page.getByRole("heading", { level: 1, name: pub.title })).toBeVisible();

    await page.goto("/en/publications");
    await expect(page.getByRole("link", { name: enPub.title }).first()).toBeVisible();
    // The ID fixture is never listed in the EN index (no wrong-language content).
    await expect(page.getByRole("link", { name: pub.title })).toHaveCount(0);
  });

  test("R5 the homepage tabs by keyboard: Right/Left/Home/End move focus and selection between the Publication Type tabs, and the panel switches without navigating", async ({ page }) => {
    await page.goto("/");
    const tabs = page.getByRole("tab");
    const count = await tabs.count();
    expect(count, "at least two Publication Type tabs (the E2E fixtures create two types)").toBeGreaterThanOrEqual(2);
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toHaveCount(1);
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "false");
    await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", (await tabs.nth(1).getAttribute("id")) ?? "");
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.first()).toBeFocused();
    await page.keyboard.press("End");
    await expect(tabs.nth(count - 1)).toBeFocused();
    await expect(tabs.nth(count - 1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(tabs.first()).toBeFocused();
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    expect(new URL(page.url()).pathname, "no navigation").toBe("/");
  });

  test("R6 the index grid view: the toggle switches layout, keeps the filters and the same publications", async ({ page }) => {
    const { pub } = facts();
    await page.goto(`/id/publications?q=${pub.searchWord}`);
    await expect(page.locator('[data-index-view="list"]')).toHaveCount(1, { timeout: 30_000 });
    await Promise.all([page.waitForURL(/[?&]view=grid/), page.getByRole("link", { name: "Grid", exact: true }).click()]);
    await expect(page.locator('[data-index-view="grid"]')).toHaveCount(1, { timeout: 30_000 });
    expect(new URL(page.url()).searchParams.get("q"), "q kept").toBe(pub.searchWord);
    await expect(page.getByRole("link", { name: pub.title }).first()).toBeVisible();
    await Promise.all([page.waitForURL((url) => !url.searchParams.has("view")), page.getByRole("link", { name: "Daftar", exact: true }).click()]);
    await expect(page.locator('[data-index-view="list"]')).toHaveCount(1, { timeout: 30_000 });
  });

  test("R7 the homepage Mulai dari sini section shows real Learning Hub cards (the E2E fixtures publish ID resources), no skeleton left", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-home-start-card]").first()).toBeVisible();
    await expect(page.locator("[data-home-start-skeleton]")).toHaveCount(0);
    // §2.27 answer 3 of 2026-12-16: the old homepage Learning Hub block is gone; this section is the only one.
    await expect(page.locator("[data-home-learning-hub]")).toHaveCount(0);
    await expect(page.locator("[data-home-learning-card]")).toHaveCount(0);
  });
  test("R9 the locale pages have the footer in their locale; its links stay in the locale and an English visitor can reach the other pages from it", async ({ page }) => {
    for (const [locale, explore, rights] of [
      ["id", "Jelajahi", "Seluruh hak cipta"],
      ["en", "Explore", "All rights reserved"],
    ] as const) {
      await page.goto(`/${locale}/privacy`);
      // `.last()`: the Suspense fallback footer and the resolved one can both be in the DOM for a moment while the About link streams in.
      const footer = page.locator(`footer[data-site-footer="${locale}"]`).last();
      await expect(footer).toBeVisible();
      await expect(footer.getByRole("navigation", { name: explore })).toBeVisible();
      await expect(footer).toContainText(rights);
      await expect(footer.locator("[data-footer-privacy]")).toHaveAttribute("href", `/${locale}/privacy`);
      await expect(footer.locator('a[data-nav-item="learning-hub"]')).toHaveAttribute("href", `/${locale}/learning-hub`);
      // M8-02/M8-03 (Owner answer 2 of 2026-12-16): Acara / Events and Bergabung / Join are in the footer of the locale pages.
      await expect(footer.locator('a[data-nav-item="events"]')).toHaveAttribute("href", `/${locale}/events`);
      await expect(footer.locator('a[data-nav-item="join"]')).toHaveAttribute("href", `/${locale}/join`);
    }
    await page.goto("/en/privacy");
    await Promise.all([
      page.waitForURL("**/en/publications"),
      page.locator('footer[data-site-footer="en"] a[data-nav-item="publications"]').last().click(),
    ]);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator('footer[data-site-footer="en"]').last()).toBeVisible();
  });

  test("R8 the grid shows the same publications in the same DOM order as the list", async ({ page }) => {
    const slugs = () => page.locator("[data-publication-slug]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-publication-slug")));
    await page.goto("/id/publications");
    const list = await slugs();
    expect(list.length, "rows on the first page").toBeGreaterThan(0);
    await page.goto("/id/publications?view=grid");
    await expect(page.locator('[data-index-view="grid"]')).toHaveCount(1, { timeout: 30_000 });
    expect(await slugs(), "grid order = list order").toEqual(list);
  });

  test("R2 the search finds the fixture by its own word, shows the no-results state for a word nothing has, and keeps the query in the URL", async ({ page }) => {
    const { pub, enPub } = facts();
    await page.goto("/id/publications");
    const box = page.getByRole("searchbox", { name: TEXT.id.search });
    await box.fill(pub.searchWord);
    await box.press("Enter");
    await page.waitForURL(/[?&]q=/);
    expect(new URL(page.url()).searchParams.get("q")).toBe(pub.searchWord);
    await expect(page.getByRole("link", { name: pub.title }).first()).toBeVisible();
    // The EN fixture does not match in the ID index.
    await expect(page.getByRole("link", { name: enPub.title })).toHaveCount(0);

    await page.goto("/id/publications?q=zzqxnonexistentword");
    await expect(page.getByText("Tidak ada publikasi yang cocok dengan pencarian ini.")).toBeVisible();

    await page.goto(`/en/publications?q=${enPub.searchWord}`);
    await expect(page.getByRole("link", { name: enPub.title }).first()).toBeVisible();
  });

  test("R3 the detail page in ID and EN: heading, language, the file panel with a public and a locked file", async ({ page }) => {
    const { pub, enPub } = facts();
    for (const [locale, record] of [
      ["id", pub],
      ["en", enPub],
    ] as const) {
      await page.goto(`/${locale}/publications/${record.slug}`);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1, name: record.title })).toBeVisible();
      await expect(fileLink(page, record.publicFileLabel)).toContainText(TEXT[locale].download);
      await expect(fileLink(page, record.registeredFileLabel)).toContainText(TEXT[locale].downloadRegistered);
    }
    // The ID slug does not exist in EN: the Mahira not-found page, never ID content in EN.
    await page.goto(`/en/publications/${pub.slug}`);
    await expect(page.getByText(pub.title)).toHaveCount(0);
  });

  test("R4 a public file downloads as a PDF with one click, without a login", async ({ page }) => {
    const { pub } = facts();
    await page.goto(`/id/publications/${pub.slug}`);
    const link = fileLink(page, pub.publicFileLabel);
    const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
    // The page itself did not navigate away.
    expect(new URL(page.url()).pathname).toBe(`/id/publications/${pub.slug}`);
  });
});
