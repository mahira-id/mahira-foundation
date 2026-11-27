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
