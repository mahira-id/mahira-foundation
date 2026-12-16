import { expect, test, type Page } from "@playwright/test";
import { fixturePdf } from "../helpers/pdf";
import { facts, hasFocusIndicator } from "./support";
/**
 * Join (M8-03; DECISIONS §2.27 answers 4, 13, 16, 18-20): the index with the
 * fixture position, Apply opening its own page, the form filled with a mouse
 * and with the keyboard and sent to `POST /api/join/applications`, the
 * on-screen confirmation, the footer link, and (second Playwright pass, the
 * form switch off) the closed state. Axe on these pages is in a11y.spec.ts.
 * Every application the specs send uses a `fixture-test-e2e-` email and CV
 * name; scripts/test-e2e.ts deletes them (record and bucket object) and
 * restores the switch.
 */
const CV = { name: "fixture-test-e2e-cv.pdf", mimeType: "application/pdf" } as const;
async function chooseCv(page: Page): Promise<void> {
  await page.locator("#field-cv").setInputFiles({ ...CV, buffer: fixturePdf("e2e application cv") });
}
test.describe("join", () => {
  test.skip(({ isMobile }) => isMobile, "flows run on the desktop project");
  test("J1 the index lists the fixture position in a four-column grid; Apply opens its own page with the position and the form", async ({ page }) => {
    const { join } = facts();
    await page.goto("/id/join");
    await expect(page.getByRole("heading", { level: 1, name: "Bergabung" })).toBeVisible();
    const card = page.locator("[data-join-card]", { hasText: join.title.id });
    await expect(card).toHaveCount(1);
    const columns = await page.locator("[data-join-grid]").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
    expect(columns, "grid columns at 1280 px").toBe(4);
    await Promise.all([page.waitForURL(`**/id/join/${join.slug.id}/apply`), card.locator("a[data-join-apply]").click()]);
    await expect(page.getByRole("heading", { level: 1, name: join.title.id })).toBeVisible();
    await expect(page.locator("[data-join-form]")).toHaveCount(1);
    await expect(page.locator("[data-join-closed]")).toHaveCount(0);
  });
  test("J2 filling the form and sending it shows the on-screen confirmation and no form; reloading the confirmation URL still shows it", async ({ page }) => {
    const { join } = facts();
    await page.goto(`/id/join/${join.slug.id}/apply`);
    await page.locator("#field-fullName").fill("Fixture Test Pelamar");
    await page.locator("#field-email").fill(join.applicantEmail);
    await page.locator("#field-phone").fill("+62 812 3456 7890");
    await page.locator("#field-city").fill("Jakarta");
    await page.locator("#field-currentStatus-professional").check();
    await page.locator("#field-institution").fill("Fixture Institute");
    await page.locator("#field-fieldOfStudy").fill("Ekonomi pembangunan");
    await page.locator("#field-motivation").fill("Fixture motivasi untuk pengujian E2E.");
    await chooseCv(page);
    await page.locator("#field-availableFrom").fill("2099-01-15");
    await page.locator("#field-availabilityDuration").fill("3 bulan");
    await page.locator("#field-consent").check();
    await Promise.all([page.waitForURL(/status=sent/), page.getByRole("button", { name: "Kirim lamaran" }).click()]);
    await expect(page.locator("[data-join-confirmation]")).toContainText("Lamaran Anda sudah kami terima.");
    await expect(page.locator("[data-join-form]")).toHaveCount(0);
    await page.reload();
    await expect(page.locator("[data-join-confirmation]")).toHaveCount(1);
  });
  test("J3 the form is completed by keyboard: Tab order follows the labels, each stop shows a focus indicator, Space ticks the consent and Enter sends", async ({ page }) => {
    const { join } = facts();
    await page.goto(`/id/join/${join.slug.id}/apply`);
    const typeInto = async (id: string, value: string) => {
      await expect(page.locator(`#${id}`), `${id} is focused`).toBeFocused();
      expect(await hasFocusIndicator(page), `${id} focus indicator`).toBe(true);
      await page.keyboard.type(value);
    };
    await page.locator("#field-fullName").focus();
    await typeInto("field-fullName", "Fixture Test Papan Ketik");
    await page.keyboard.press("Tab");
    await typeInto("field-email", join.applicantEmail.replace("@", "-kb@"));
    await page.keyboard.press("Tab");
    await typeInto("field-phone", "081234567890");
    await page.keyboard.press("Tab");
    await typeInto("field-city", "Bandung");
    // The radio group: Tab enters it, the arrow key picks the second option (Lulusan baru).
    await page.keyboard.press("Tab");
    await expect(page.locator("#field-currentStatus-student")).toBeFocused();
    expect(await hasFocusIndicator(page), "radio focus indicator").toBe(true);
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#field-currentStatus-fresh_graduate")).toBeChecked();
    await page.keyboard.press("Tab");
    await typeInto("field-institution", "Fixture Universitas");
    await page.keyboard.press("Tab");
    await typeInto("field-fieldOfStudy", "Kebijakan publik");
    await page.keyboard.press("Tab");
    await typeInto("field-motivation", "Fixture motivasi lewat papan ketik.");
    await page.keyboard.press("Tab");
    await expect(page.locator("#field-cv")).toBeFocused();
    // A native file dialog cannot be driven by key presses; the file is attached to the focused input.
    await chooseCv(page);
    await page.keyboard.press("Tab");
    await expect(page.locator("#field-availableFrom")).toBeFocused();
    await page.keyboard.type("01152099");
    for (let i = 0; i < 4 && !(await page.locator("#field-availabilityDuration").evaluate((element) => element === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await typeInto("field-availabilityDuration", "2 bulan");
    for (const id of ["field-portfolioUrl", "field-experience", "field-referralSource"]) {
      await page.keyboard.press("Tab");
      await expect(page.locator(`#${id}`), `${id} is next`).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(page.locator("#field-consent")).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.locator("#field-consent")).toBeChecked();
    // The honeypot is skipped (tabindex -1): the privacy link, then the submit button.
    await page.keyboard.press("Tab");
    await expect(page.locator("a[data-join-privacy]")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Kirim lamaran" })).toBeFocused();
    await Promise.all([page.waitForURL(/status=sent/), page.keyboard.press("Enter")]);
    await expect(page.locator("[data-join-confirmation]")).toBeVisible();
  });
  test("J4 the apply page in English: the English texts, the form and the English confirmation; the privacy link opens in a new tab", async ({ page }) => {
    const { join } = facts();
    await page.goto(`/en/join/${join.slug.en}/apply`);
    await expect(page.getByRole("heading", { level: 1, name: join.title.en })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send application" })).toBeVisible();
    const privacy = page.locator("a[data-join-privacy]");
    await expect(privacy).toHaveAttribute("href", "/en/privacy");
    await expect(privacy).toHaveAttribute("target", "_blank");
    await expect(privacy).toHaveAttribute("rel", "noopener noreferrer");
    await page.goto(`/en/join/${join.slug.en}/apply?status=sent`);
    await expect(page.locator("[data-join-confirmation]")).toContainText("We have received your application.");
  });
  test("J5 the honeypot field is outside the tab order and not visible", async ({ page }) => {
    const { join } = facts();
    await page.goto(`/id/join/${join.slug.id}/apply`);
    const trap = page.locator("[data-join-honeypot] input[name='website']");
    await expect(trap).toHaveAttribute("tabindex", "-1");
    const box = await page.locator("[data-join-honeypot]").boundingBox();
    expect(box === null || (box.width <= 1 && box.height <= 1), "the honeypot wrapper is not visible").toBe(true);
  });
  test("J6 the footer of the homepage links to Bergabung and the header does not", async ({ page }) => {
    await page.goto("/");
    const link = page.locator('footer a[data-nav-item="join"]');
    await expect(link).toHaveAttribute("href", "/id/join");
    await expect(page.locator('header a[data-nav-item="join"]')).toHaveCount(0);
    await Promise.all([page.waitForURL("**/id/join"), link.click()]);
    await expect(page.getByRole("heading", { level: 1, name: "Bergabung" })).toBeVisible();
  });
  test("J7 @join-closed with the switch off the apply page shows the closed notice and no form, in ID and EN", async ({ page }) => {
    const { join } = facts();
    await page.goto(`/id/join/${join.slug.id}/apply`);
    await expect(page.locator("[data-join-closed]")).toContainText("Pendaftaran belum dibuka.");
    await expect(page.locator("[data-join-form]")).toHaveCount(0);
    await page.goto(`/en/join/${join.slug.en}/apply`);
    await expect(page.locator("[data-join-closed]")).toContainText("Applications are not open yet.");
    await expect(page.locator("[data-join-form]")).toHaveCount(0);
  });
});
test.describe("join, both viewports", () => {
  test("J8 the footer of the /id and /en pages links to Bergabung / Join in its own locale; the link opens the Join index", async ({ page }) => {
    for (const [from, locale, label] of [["/id/publications", "id", "Bergabung"], ["/en/publications", "en", "Join"], ["/en/learning-hub", "en", "Join"]] as const) {
      await page.goto(from);
      const link = page.locator('footer a[data-nav-item="join"]').last();
      await expect(link, `${from}: footer Join link`).toHaveText(label);
      await expect(link).toHaveAttribute("href", `/${locale}/join`);
      await expect(page.locator('header a[data-nav-item="join"]'), `${from}: no Join item in the header`).toHaveCount(0);
    }
    await page.goto("/en/publications");
    await Promise.all([page.waitForURL("**/en/join"), page.locator('footer a[data-nav-item="join"]').last().click()]);
    await expect(page.getByRole("heading", { level: 1, name: "Join" })).toBeVisible();
  });
});
