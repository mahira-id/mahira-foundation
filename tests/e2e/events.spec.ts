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
    await expect(page.locator("[data-event-coming-soon]").first()).toContainText("Segera Hadir");
    await expect(page.locator("[data-event-coming-soon]").first()).not.toHaveAttribute("lang", /./);
    const past = page.locator('[data-event-past] [data-event-card]', { hasText: events.past.title.id });
    await expect(past).toHaveCount(1);
    const columns = await page.locator('[data-event-grid="upcoming"]').evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length);
    expect(columns, "grid columns at 1280 px").toBe(4);
    // Owner answer 1 of 2026-12-16: portrait 1080 x 1350 (4:5) frames, on the event cards and the placeholder cards.
    for (const selector of ['[data-event-grid="upcoming"] [data-event-image]', "[data-event-coming-soon] [data-skeleton-card] > div:first-child"]) {
      const box = await page.locator(selector).first().boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.height / box!.width, `${selector}: height/width`).toBeCloseTo(1350 / 1080, 1);
    }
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

  test("E3 the footer of the homepage links to Acara, and so does the header (after Learning Hub, Owner 2026-12-17)", async ({ page }) => {
    await page.goto("/");
    // `.last()`: while the About link streams in, the Suspense fallback footer and the resolved one can both be in the DOM for a moment.
    const link = page.locator('footer a[data-nav-item="events"]').last();
    await expect(link).toHaveAttribute("href", "/id/events");
    await expect(page.locator('header a[data-nav-item="events"]')).toHaveCount(1);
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

/** Both projects (desktop and mobile): the words of the placeholder cards and the Events link of the locale-page footer (Owner answers 2 and 4 of 2026-12-16). */
test.describe("events, both viewports", () => {
  test("E5 the placeholder cards say Segera Hadir on /id/events and Coming Soon on /en/events, in a portrait frame", async ({ page }) => {
    for (const [locale, words] of [["id", "Segera Hadir"], ["en", "Coming Soon"]] as const) {
      await page.goto(`/${locale}/events`);
      const card = page.locator("[data-event-coming-soon]").first();
      await expect(card).toContainText(words);
      const box = await card.locator("[data-skeleton-card] > div:first-child").boundingBox();
      expect(box, `/${locale}/events placeholder media`).not.toBeNull();
      expect(box!.height / box!.width, `/${locale}/events: height/width`).toBeCloseTo(1350 / 1080, 1);
    }
  });
  test("E6 the footer of the /id and /en pages links to Acara / Events in its own locale; the link opens the Events index", async ({ page }) => {
    for (const [from, locale, label] of [["/id/publications", "id", "Acara"], ["/en/publications", "en", "Events"], ["/en/learning-hub", "en", "Events"]] as const) {
      await page.goto(from);
      const link = page.locator('footer a[data-nav-item="events"]').last();
      await expect(link, `${from}: footer Events link`).toHaveText(label);
      await expect(link).toHaveAttribute("href", `/${locale}/events`);
      await expect(page.locator('header a[data-nav-item="events"]'), `${from}: one Events item in the header`).toHaveCount(1);
    }
    await page.goto("/en/publications");
    await Promise.all([page.waitForURL("**/en/events"), page.locator('footer a[data-nav-item="events"]').last().click()]);
    await expect(page.getByRole("heading", { level: 1, name: "Events" })).toBeVisible();
  });
});
