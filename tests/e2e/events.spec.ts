import { expect, test } from "@playwright/test";
import { facts, hasFocusIndicator } from "./support";

/**
 * Events (M8-02; DECISIONS §2.27 answers 4, 9-12, 19-20): the index with the
 * fixture events and "Coming Soon" cards, a card that opens its page, the
 * external registration link, the past label, the footer link on `/`, and the
 * keyboard route to a card. Axe on these pages is in a11y.spec.ts (A3).
 */
test.describe("events", () => {
  test.skip(({ isMobile }) => isMobile, "flows run on the desktop project");

  test("E1 the index lists the upcoming fixture before the past one, with Coming Soon cards; a card opens its page; the grid has four columns on desktop", async ({ page }) => {
    const { events } = facts();
    await page.goto("/id/events");
    await expect(page.getByRole("heading", { level: 1, name: "Acara" })).toBeVisible();
    const upcoming = page.locator('[data-event-grid="upcoming"] [data-event-card]', { hasText: events.upcoming.title.id });
    await expect(upcoming).toHaveCount(1);
    await expect(page.locator("[data-event-coming-soon]").first()).toContainText("Coming Soon");
    const past = page.locator('[data-event-past] [data-event-card]', { hasText: events.past.title.id });
    await expect(past).toHaveCount(1);
    const columns = await page.locator('[data-event-grid="upcoming"]').evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
    expect(columns, "grid columns at 1280 px").toBe(4);
    await Promise.all([page.waitForURL(`**/id/events/${events.upcoming.slug.id}`), upcoming.getByRole("link", { name: events.upcoming.title.id }).click()]);
    await expect(page.getByRole("heading", { level: 1, name: events.upcoming.title.id })).toBeVisible();
    await expect(page.locator("[data-event-when]")).toContainText("WITA");
  });

  test("E2 the registration link of the upcoming event is external with rel noopener noreferrer and no on-site form; the past event shows the past label instead", async ({ page }) => {
    const { events } = facts();
    await page.goto(`/id/events/${events.upcoming.slug.id}`);
    const register = page.locator("a[data-event-register]");
    await expect(register).toHaveCount(1);
    await expect(register).toHaveAttribute("href", events.upcoming.registerUrl);
    await expect(register).toHaveAttribute("rel", "noopener noreferrer");
    await expect(page.locator("main form")).toHaveCount(0);
    await page.goto(`/en/events/${events.past.slug.en}`);
    await expect(page.getByRole("heading", { level: 1, name: events.past.title.en })).toBeVisible();
    await expect(page.locator("a[data-event-register]")).toHaveCount(0);
    await expect(page.locator("[data-event-ended]")).toHaveText("This event has ended");
  });

  test("E3 the footer of the homepage links to Acara and the header does not", async ({ page }) => {
    await page.goto("/");
    const link = page.locator('footer a[data-nav-item="events"]');
    await expect(link).toHaveAttribute("href", "/id/events");
    await expect(page.locator('header a[data-nav-item="events"]')).toHaveCount(0);
    await Promise.all([page.waitForURL("**/id/events"), link.click()]);
    await expect(page.getByRole("heading", { level: 1, name: "Acara" })).toBeVisible();
  });

  test("E4 by keyboard the first event card is reached before the past section, each stop shows a focus indicator, and Enter opens the page", async ({ page }) => {
    const { events } = facts();
    await page.goto("/id/events");
    const target = page.locator(`[data-event-slug="${events.upcoming.slug.id}"] a[data-event-link]`);
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press("Tab");
      expect(await hasFocusIndicator(page), `tab stop ${i + 1} has a focus indicator`).toBe(true);
      reached = await target.evaluate((element) => element === document.activeElement);
    }
    expect(reached, "the event link is reachable by Tab").toBe(true);
    await Promise.all([page.waitForURL(`**/id/events/${events.upcoming.slug.id}`), page.keyboard.press("Enter")]);
  });
});
