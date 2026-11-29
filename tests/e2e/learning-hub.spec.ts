import { expect, test } from "@playwright/test";

import { facts } from "./support";

/**
 * Learning Hub (M4-01; DECISIONS §2.16 decision 8A): the catalog by theme, a
 * guide page, and the YouTube player that loads only after the play button
 * is pressed. Requests to YouTube are answered locally (204) and recorded, so
 * the spec never contacts Google and can tell what the page asked for.
 */
test.describe("learning hub", () => {
  test.skip(({ isMobile }) => isMobile, "flows run on the desktop project");

  test("L1 the catalog shows the fixture theme with its video and guide; the guide card opens the guide page", async ({ page }) => {
    const { hub } = facts();
    await page.goto("/id/learning-hub");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: hub.topicName.id })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: hub.video.title.id })).toBeVisible();
    const card = page.locator('[data-lh-card="guide"]', { hasText: hub.guide.title.id });
    await Promise.all([page.waitForURL(`**/id/learning-hub/${hub.guide.slug.id}`), card.locator("a[data-lh-read]").click()]);
    await expect(page.getByRole("heading", { level: 1, name: hub.guide.title.id })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: hub.guide.heading.id })).toBeVisible();

    await page.goto("/en/learning-hub");
    await expect(page.getByRole("heading", { level: 2, name: hub.topicName.en })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: hub.video.title.en })).toBeVisible();
    await page.goto(`/en/learning-hub/${hub.guide.slug.en}`);
    await expect(page.getByRole("heading", { level: 1, name: hub.guide.title.en })).toBeVisible();
  });

  test("L2 no youtube-nocookie.com iframe or request before play; after the click the nocookie iframe loads", async ({ page, context }) => {
    const { hub } = facts();
    const hosts: string[] = [];
    await context.route(/(youtube-nocookie\.com|youtube\.com|ytimg\.com)/, async (route) => {
      hosts.push(new URL(route.request().url()).hostname);
      await route.fulfill({ status: 204, body: "" });
    });
    await page.goto("/id/learning-hub");
    const player = page.locator("[data-lh-player]").first();
    await expect(player).toHaveAttribute("data-playing", "false");
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(hosts.filter((host) => host.includes("youtube-nocookie.com")), "no player request before play").toEqual([]);

    await page.getByRole("button", { name: new RegExp(hub.video.title.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).click();
    const frame = page.locator("iframe[data-lh-iframe]");
    await expect(frame).toHaveCount(1);
    await expect(frame).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\/fixtureVid1\?/);
    await expect(frame).toHaveAttribute("title", new RegExp(hub.video.title.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    await expect.poll(() => hosts.some((host) => host.includes("youtube-nocookie.com"))).toBe(true);
  });
});
