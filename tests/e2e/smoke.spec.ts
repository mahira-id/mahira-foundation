import { expect, test } from "@playwright/test";

/**
 * Anonymous smoke checks (`@smoke`, M4-01). They need no fixtures and no CMS,
 * so they also run against Production after a deploy:
 * `bun run test:e2e --smoke --base-url https://mahira.id --production`.
 * Pages that need the CMS data or accounts are not checked here; S4 (only
 * with `--production`, M4 PR-2) checks the three things that must hold on the
 * live site once the CMS is on: the first-user door is closed, `/admin/login`
 * is `noindex`, and `/api/keepalive` refuses a request without the cron secret.
 */
test.describe("smoke", () => {
  test.skip(({ isMobile }) => isMobile, "one viewport is enough for the smoke checks");

  test("S1 the homepage answers 200 with the Mahira title and the security headers @smoke", async ({ request }) => {
    const response = await request.get("/");
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("Mahira Indonesia Development");
    const headers = response.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toBe("frame-ancestors 'none'");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  for (const [locale, title, label] of [
    ["id", "Kebijakan privasi (draf)", "Draf — belum disetujui reviewer hukum"],
    ["en", "Privacy policy (draft)", "Draft — not yet approved by legal review"],
  ] as const) {
    test(`S2 the draft privacy page /${locale}/privacy shows the draft label, is noindex and names the processors @smoke`, async ({ page }) => {
      const response = await page.goto(`/${locale}/privacy`);
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page.locator("[data-privacy-draft]")).toHaveText(label);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      const main = await page.locator("main").innerText();
      for (const name of ["Supabase", "Vercel", "Resend", "Google", "Cloudflare", "eu-central-1", "eu-west-1", "ap-northeast-1"]) {
        expect(main).toContain(name);
      }
    });
  }

  test("S3 robots.txt has the form of the environment, and the sitemap does not list the privacy page @smoke", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const text = await robots.text();
    if (process.env.E2E_EXPECT_PRODUCTION === "1") {
      expect(text).toContain("Allow: /");
      expect(text).toContain("Disallow: /api/files/");
      expect(text).toContain("Disallow: /api/learning-hub/files/");
      expect(text).toContain("Sitemap: https://mahira.id/sitemap.xml");
    } else {
      expect(text).toMatch(/Disallow: \/(\s|$)/);
      expect(text).not.toContain("Sitemap:");
    }
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).not.toContain("/privacy");
  });
  test("S4 Production: the first-user door is closed, /admin/login is noindex, /api/keepalive refuses without the secret @smoke", async ({ request }) => {
    test.skip(process.env.E2E_EXPECT_PRODUCTION !== "1", "Production only (--production)");
    // proxy.ts firstUserGuard answers a closed 404 on Production while a staff user exists.
    expect((await request.get("/admin/create-first-user", { maxRedirects: 0 })).status()).toBe(404);
    const register = await request.post("/api/users/first-register", { data: {}, maxRedirects: 0 });
    expect(register.status()).toBe(404);
    const login = await request.get("/admin/login", { maxRedirects: 0 });
    expect(login.status()).toBe(200);
    expect(login.headers()["x-robots-tag"]).toMatch(/noindex/);
    const keepalive = await request.get("/api/keepalive", { maxRedirects: 0 });
    expect(keepalive.status()).toBe(401);
    expect(keepalive.headers()["cache-control"]).toMatch(/no-store/);
  });});
