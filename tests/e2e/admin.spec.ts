import { expect, test } from "@playwright/test";

import { editorPassword, facts } from "./support";

/**
 * Staff admin (M4-01): `/admin` sends an anonymous visitor to the login page,
 * the fixture Editor `fixture-test-e2e-editor@example.invalid` (never the
 * Owner) logs in, opens the dashboard and a publication edit page, and logs
 * out. The admin pages hold no iframe, so the `frame-ancestors 'none'` /
 * `X-Frame-Options: DENY` headers (M4-02 S7, ENVIRONMENTS §3.1 DEC-006
 * recheck) break nothing the admin shows. The admin UI language is Payload's
 * default (English); the content locale of the edit page is the default `id`.
 */
test.describe("admin", () => {
  test.skip(({ isMobile }) => isMobile, "flows run on the desktop project");

  test("AM1 /admin redirects to the login page, the Editor logs in, sees the dashboard and the edit page without iframes, and logs out", async ({ page }) => {
    const { editorEmail, pub } = facts();

    await page.goto("/admin");
    await page.waitForURL(/\/admin\/login/);
    await page.locator("#field-email").fill(editorEmail);
    await page.locator("#field-password").fill(editorPassword());
    await Promise.all([page.waitForURL((url) => url.pathname === "/admin"), page.locator('form button[type="submit"]').click()]);
    await expect(page.getByText("Dashboard").first()).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);

    // The fixture publication's edit page (content locale: id).
    const found = await page.request.get(`/api/publications?where[slug][equals]=${pub.slug}&depth=0&limit=1`);
    expect(found.status()).toBe(200);
    const id = ((await found.json()) as { docs: { id: number }[] }).docs[0]?.id;
    expect(typeof id).toBe("number");
    await page.goto(`/admin/collections/publications/${id}?locale=id`);
    await expect(page.locator("#field-title")).toHaveValue(pub.title);
    await expect(page.locator("iframe")).toHaveCount(0);

    // The upload form of the files collection (no iframe either).
    await page.goto("/admin/collections/publication-files/create");
    await expect(page.locator("iframe")).toHaveCount(0);

    // Payload logs out in the browser on this page: wait for its message before leaving it.
    await page.goto("/admin/logout");
    await expect(page.getByText(/logged out/i).first()).toBeVisible();
    await page.goto("/admin");
    await page.waitForURL(/\/admin\/login/);
  });

  test("AM2 a wrong password does not log in", async ({ page }) => {
    const { editorEmail } = facts();
    await page.goto("/admin/login");
    await page.locator("#field-email").fill(editorEmail);
    await page.locator("#field-password").fill("not-the-password-0000");
    await page.locator('form button[type="submit"]').click();
    await expect(page.locator(".Toastify, [role='status'], [role='alert']").first()).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/admin/login");
  });
});
