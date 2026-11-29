import { expect, test } from "@playwright/test";

import { TEXT, facts, fileLink, fillLogin } from "./support";

/**
 * Public account and a `registered` file (M4-01; M5-03/M5-04): the locked
 * button sends a visitor to the login page with the return path, a verified
 * account comes back to the publication and downloads the PDF. The download
 * route is also asked without a session (303, never a file). Fixture account
 * `fixture-test-auth-e2e-reader@example.invalid`; no cookie or URL is printed.
 */
test.describe("registered download", () => {
  test.skip(({ isMobile }) => isMobile, "flows run on the desktop project");

  test("RG1 a visitor presses the locked download, logs in, comes back to the publication and downloads the PDF", async ({ page }) => {
    const { pub } = facts();
    const detail = `/id/publications/${pub.slug}`;
    await page.goto(detail);
    const locked = fileLink(page, pub.registeredFileLabel);
    await expect(locked).toContainText(TEXT.id.downloadRegistered);

    // Without a session the route answers a login redirect, never the file.
    const href = await locked.getAttribute("href");
    expect(href).toMatch(/^\/api\/files\/\d+\/download$/);
    const anonymous = await page.request.get(href as string, { maxRedirects: 0 });
    expect(anonymous.status()).toBe(303);
    expect(new URL(anonymous.headers().location ?? "", page.url()).pathname).toBe("/id/login");

    await locked.click();
    await page.waitForURL(/\/id\/login\?/);
    expect(new URL(page.url()).searchParams.get("next")).toBe(detail);

    await fillLogin(page, "id");
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
    const [download] = await Promise.all([page.waitForEvent("download"), fileLink(page, pub.registeredFileLabel).click()]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
    expect(new URL(page.url()).pathname).toBe(detail);
  });

  test("RG2 the English flow returns to the English publication", async ({ page }) => {
    const { enPub } = facts();
    const detail = `/en/publications/${enPub.slug}`;
    await page.goto(detail);
    await fileLink(page, enPub.registeredFileLabel).click();
    await page.waitForURL(/\/en\/login\?/);
    await fillLogin(page, "en");
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
    const [download] = await Promise.all([page.waitForEvent("download"), fileLink(page, enPub.registeredFileLabel).click()]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });
});
