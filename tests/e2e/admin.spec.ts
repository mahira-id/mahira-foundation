import { expect, test, type Page } from "@playwright/test";

import { editorPassword, facts } from "./support";

/**
 * Staff admin (M4-01): `/admin` sends an anonymous visitor to the login page,
 * the fixture Editor `fixture-test-e2e-editor@example.invalid` (never the
 * Owner) logs in, opens the dashboard, a publication edit page, the upload
 * drawer of its `files` field and the Preview button, and logs out. The admin
 * pages hold no iframe and Preview opens a new tab, so the
 * `frame-ancestors 'none'` / `X-Frame-Options: DENY` headers (M4-02 S7b,
 * Owner answer 9, ENVIRONMENTS §3.1 DEC-006 recheck) break nothing the admin
 * shows. The admin UI language is Payload's default (English); the content
 * locale of the edit page is the default `id`. The file chosen in the drawer
 * is never saved.
 */

/** A tiny PDF for the upload drawer; it stays in the browser (never saved). */
const DRAWER_PDF = { name: "e2e-drawer-check.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n") };

async function loginAsEditor(page: Page): Promise<void> {
  await page.goto("/admin");
  await page.waitForURL(/\/admin\/login/);
  await page.locator("#field-email").fill(facts().editorEmail);
  await page.locator("#field-password").fill(editorPassword());
  await Promise.all([page.waitForURL((url) => url.pathname === "/admin"), page.locator('form button[type="submit"]').click()]);
  await expect(page.getByText("Dashboard").first()).toBeVisible();
}

/** Opens the fixture publication's edit page (content locale: id) and returns its response. */
async function openPublicationEdit(page: Page) {
  const { pub } = facts();
  // A browser adds Sec-Fetch-Site itself; Playwright's request context does not, and with the csrf list
  // (payload/csrf.ts, M4 PR-2) Payload ignores a staff cookie without it.
  const found = await page.request.get(`/api/publications?where[slug][equals]=${pub.slug}&depth=0&limit=1`, {
    headers: { "Sec-Fetch-Site": "same-origin" },
  });
  expect(found.status()).toBe(200);
  const id = ((await found.json()) as { docs: { id: number }[] }).docs[0]?.id;
  expect(typeof id).toBe("number");
  const response = await page.goto(`/admin/collections/publications/${id}?locale=id`);
  await expect(page.locator("#field-title")).toHaveValue(pub.title);
  return response;
}

test.describe("admin", () => {
  test.skip(({ isMobile }) => isMobile, "flows run on the desktop project");

  test("AM1 /admin redirects to the login page, the Editor logs in, sees the dashboard, the edit page and its upload drawer without iframes, and logs out", async ({ page }) => {
    // Cold admin routes compile slowly on a loaded machine: triple the 90 s default.
    test.slow();
    await loginAsEditor(page);
    await expect(page.locator("iframe")).toHaveCount(0);

    // The edit page is served with the anti-framing headers and works under them.
    const edit = await openPublicationEdit(page);
    expect(edit?.headers()["x-frame-options"]).toBe("DENY");
    expect(edit?.headers()["content-security-policy"]).toBe("frame-ancestors 'none'");
    await expect(page.locator("iframe")).toHaveCount(0);

    // The upload drawer of the `files` field ("Create New" opens Payload's
    // bulk upload drawer): empty, then with a PDF chosen (its upload form).
    await page.locator("#field-files .upload__createNewToggler").click();
    const drawer = page.locator(".bulk-upload--add-files");
    await expect(drawer.getByRole("button", { name: "Select a file" })).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    await drawer.locator('input[type="file"]').setInputFiles(DRAWER_PDF);
    await expect(page.locator(".file-selections").getByText(DRAWER_PDF.name).first()).toBeVisible();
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

  test("AM3 Preview on the edit page opens the draft in a new tab, and neither page holds an iframe", async ({ page, context }) => {
    const { pub } = facts();
    await loginAsEditor(page);
    await openPublicationEdit(page);

    const [tab] = await Promise.all([context.waitForEvent("page"), page.locator("#preview-button").click()]);
    await tab.waitForURL((url) => url.pathname === `/id/publications/${pub.slug}`);
    await expect(tab.locator("[data-preview-banner]")).toBeVisible();
    await expect(tab.locator('[data-preview="true"]')).toBeVisible();
    await expect(tab.locator("iframe")).toHaveCount(0);
    // Preview did not render inside the edit page either.
    expect(new URL(page.url()).pathname).toMatch(/^\/admin\/collections\/publications\/\d+$/);
    await expect(page.locator("iframe")).toHaveCount(0);
    await tab.close();
  });
});
