import { expect, test, type Page } from "@playwright/test";

/**
 * Layout checks of the UI polish of 2026-12-16 (Owner requests 2 to 9 of
 * Part 3), on the `desktop` and `mobile` projects: the footer at the viewport
 * bottom on short pages (also the two not-found pages, in the page locale),
 * no header button on `/`, the view toggle in the filter row, the select
 * chevron clear of the text, and the toggle icons. Fixtures `fixture-test-e2e-*`.
 */
async function footerGap(page: Page): Promise<{ footers: number; gap: number }> {
  return page.evaluate(() => {
    const footers = Array.from(document.querySelectorAll("footer[data-site-footer]"));
    const last = footers[footers.length - 1];
    if (!last) return { footers: 0, gap: Number.POSITIVE_INFINITY };
    const bottom = last.getBoundingClientRect().bottom + window.scrollY;
    const page = Math.max(window.innerHeight, document.documentElement.scrollHeight);
    return { footers: footers.length, gap: Math.abs(page - bottom) };
  });
}

test.describe("layout", () => {
  test("LY1 the footer sits at the bottom of the viewport on short pages, including both not-found pages", async ({ page }) => {
    const cases: [string, "id" | "en"][] = [
      ["/id/publications/fixture-test-e2e-no-such-slug", "id"],
      ["/en/publications/fixture-test-e2e-no-such-slug", "en"],
      ["/foo", "id"],
      ["/id/join", "id"],
      ["/en/join", "en"],
      ["/id/learning-hub/fixture-test-e2e-no-such-slug", "id"],
    ];
    for (const [path, locale] of cases) {
      await page.goto(path);
      await expect(page.locator(`footer[data-site-footer="${locale}"]`).last(), `${path}: footer in ${locale}`).toBeVisible();
      const { gap } = await footerGap(page);
      expect(gap, `${path}: the footer ends at the bottom of the viewport or of the page (gap ${gap}px)`).toBeLessThanOrEqual(1);
    }
    await page.goto("/foo");
    await expect(page.locator("html")).toHaveAttribute("lang", "id");
    await expect(page.locator('section[lang="en"]')).toHaveCount(1);
  });

  test("LY2 the homepage header has no Jelajahi publikasi button (also with the mobile menu open); the page body keeps its links", async ({ page, isMobile }) => {
    await page.goto("/");
    const banner = page.getByRole("banner");
    await expect(banner.getByText("Jelajahi publikasi")).toHaveCount(0);
    if (isMobile) {
      await page.getByRole("button", { name: "Buka menu" }).click();
      await expect(page.locator("#mobile-navigation")).toBeVisible();
      await expect(banner.getByText("Jelajahi publikasi")).toHaveCount(0);
    }
    expect(await page.getByRole("link", { name: "Jelajahi publikasi" }).count(), "in-page links").toBeGreaterThan(0);
  });

  test("LY3 the select chevron is drawn inside the right padding, clear of the text, for every filter", async ({ page }) => {
    await page.goto("/id/publications");
    const selects = page.locator("form select");
    expect(await selects.count(), "at least one filter select").toBeGreaterThan(0);
    const result = await selects.evaluateAll((nodes) =>
      nodes.map((node) => {
        const style = getComputedStyle(node);
        const chevron = node.parentElement?.querySelector("svg")?.getBoundingClientRect();
        const box = node.getBoundingClientRect();
        return { id: node.id, appearance: style.appearance, padding: Number.parseFloat(style.paddingRight), chevronLeft: chevron?.left ?? 0, selectRight: box.right, textRight: box.right - Number.parseFloat(style.paddingRight) };
      }),
    );
    for (const item of result) {
      expect(item.appearance, `${item.id}: native arrow off`).toBe("none");
      expect(item.padding, `${item.id}: right padding`).toBeGreaterThanOrEqual(40);
      expect(item.chevronLeft, `${item.id}: the chevron starts after the text area`).toBeGreaterThanOrEqual(item.textRight);
      expect(item.chevronLeft, `${item.id}: the chevron is inside the select`).toBeLessThan(item.selectRight);
    }
  });

  test("LY4 the view toggle has an icon before each label and sits in the filter row on a wide screen, and the grid link keeps working", async ({ page, isMobile }) => {
    await page.goto("/id/publications");
    const toggle = page.locator("[data-index-view-toggle]");
    await expect(toggle).toBeVisible();
    for (const view of ["list", "grid"] as const) {
      const link = toggle.locator(`a[data-view="${view}"]`);
      await expect(link.locator('svg[aria-hidden="true"]'), `${view}: one decorative icon`).toHaveCount(1);
      expect(await link.evaluate((node) => node.firstElementChild?.tagName.toLowerCase()), `${view}: the icon comes first`).toBe("svg");
    }
    if (!isMobile) {
      const search = await page.locator("#filter-q").boundingBox();
      const box = await toggle.boundingBox();
      expect(search && box, "boxes").toBeTruthy();
      const overlap = Math.min(search!.y + search!.height, box!.y + box!.height) - Math.max(search!.y, box!.y);
      expect(overlap, "the toggle shares the row of the search field").toBeGreaterThan(0);
      // The count is the element right above the list, below the filter band.
      const count = await page.locator("[data-index-count]").boundingBox();
      expect(count!.y, "the count is below the toggle").toBeGreaterThan(box!.y + box!.height);
    }
    await Promise.all([page.waitForURL(/[?&]view=grid/), toggle.locator('a[data-view="grid"]').click()]);
    await expect(page.locator('[data-index-view="grid"]')).toHaveCount(1, { timeout: 30_000 });
  });
});
