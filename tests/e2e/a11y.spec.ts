import { expect, test, type Page } from "@playwright/test";

import { TEXT, auditLine, facts, hasFocusIndicator, loginPublic, runAxe, type Locale } from "./support";

/**
 * Accessibility audit (M4-01, DECISIONS §2.22 decision 13; PDD §12, SRS
 * NFR-006/007, RELEASE-CHECKLIST §4): axe-core with the WCAG 2.2 AA tags on
 * every public page in ID and EN, on the `desktop` (1280×800) and `mobile`
 * (Pixel 7) projects. The gate is 0 serious or critical violations; moderate
 * and minor ones are listed in the output (`[a11y]` lines) for the record.
 * Then keyboard checks (skip link, focus indicators, search and filters, the
 * YouTube facade, the login form) and reflow at 320 px (WCAG 1.4.10).
 */
type Case = {
  name: string;
  path: (locale: Locale) => string;
  before?: (page: Page, locale: Locale) => Promise<void>;
  /** Asserts the page is the real one (not a not-found page, which would also pass axe). */
  shows?: (page: Page, locale: Locale) => Promise<void>;
};

function cases(): Case[] {
  const { pub, enPub, hub, events, join } = facts();
  const record = (locale: Locale) => (locale === "id" ? pub : enPub);
  return [
    { name: "publication index", path: (l) => `/${l}/publications` },
    {
      name: "publication index, grid view",
      path: (l) => `/${l}/publications?view=grid`,
      shows: async (page) => {
        await expect(page.locator('[data-index-view="grid"]'), "grid layout").toHaveCount(1);
        await expect(page.locator("[data-index-grid] > li").first(), "a grid card").toBeVisible();
      },
    },
    { name: "search results", path: (l) => `/${l}/publications?q=${record(l).searchWord}` },
    { name: "search no results", path: (l) => `/${l}/publications?q=zzqxnonexistentword` },
    { name: "publication detail with a locked file", path: (l) => `/${l}/publications/${record(l).slug}` },
    { name: "unknown publication (not-found page)", path: (l) => `/${l}/publications/fixture-test-e2e-no-such-slug` },
    {
      name: "learning hub catalog",
      path: (l) => `/${l}/learning-hub`,
      shows: async (page) => expect(page.locator("[data-lh-toolkits]"), "Toolkit section of the catalog").toHaveCount(1),
    },
    { name: "learning hub guide", path: (l) => `/${l}/learning-hub/${hub.guide.slug[l]}` },
    {
      name: "learning hub toolkit (file panel)",
      path: (l) => `/${l}/learning-hub/${hub.toolkit.slug[l]}`,
      shows: async (page, l) => {
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(hub.toolkit.title[l]);
        await expect(page.locator('a[href^="/api/learning-hub/files/"]').first(), "toolkit file link").toBeVisible();
      },
    },
    {
      name: "events index (fixtures and Coming Soon cards)",
      path: (l) => `/${l}/events`,
      shows: async (page, l) => {
        await expect(page.getByRole("heading", { level: 2, name: events.upcoming.title[l] }), "an upcoming event card").toBeVisible();
        await expect(page.locator("[data-event-coming-soon]").first(), "a Coming Soon card").toBeVisible();
        await expect(page.locator("[data-event-past]"), "the past section").toHaveCount(1);
      },
    },
    {
      name: "event, upcoming (registration link)",
      path: (l) => `/${l}/events/${events.upcoming.slug[l]}`,
      shows: async (page, l) => {
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(events.upcoming.title[l]);
        await expect(page.locator("a[data-event-register]"), "registration link").toHaveCount(1);
      },
    },
    {
      name: "event, past (no registration)",
      path: (l) => `/${l}/events/${events.past.slug[l]}`,
      shows: async (page, l) => {
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(events.past.title[l]);
        await expect(page.locator("[data-event-ended]"), "past label").toHaveCount(1);
      },
    },
    {
      name: "join index (fixture position, grid)",
      path: (l) => `/${l}/join`,
      shows: async (page, l) => {
        await expect(page.getByRole("heading", { level: 2, name: join.title[l] }), "a position card").toBeVisible();
        await expect(page.locator("[data-join-apply]").first(), "an Apply link").toBeVisible();
      },
    },
    {
      name: "join apply page (form open)",
      path: (l) => `/${l}/join/${join.slug[l]}/apply`,
      shows: async (page, l) => {
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(join.title[l]);
        await expect(page.locator("[data-join-form]"), "the form").toHaveCount(1);
      },
    },
    {
      name: "join apply page (invalid answer, error summary)",
      path: (l) => `/${l}/join/${join.slug[l]}/apply?status=invalid&fields=email,cv,consent`,
      shows: async (page) => {
        await expect(page.locator("[data-join-invalid]"), "the error summary").toHaveCount(1);
        await expect(page.locator("#field-email"), "email is marked invalid").toHaveAttribute("aria-invalid", "true");
      },
    },
    {
      name: "join apply page (confirmation)",
      path: (l) => `/${l}/join/${join.slug[l]}/apply?status=sent`,
      shows: async (page) => expect(page.locator("[data-join-confirmation]"), "the confirmation").toHaveCount(1),
    },
    { name: "about", path: (l) => `/${l}/about` },
    { name: "privacy", path: (l) => `/${l}/privacy` },
    { name: "login", path: (l) => `/${l}/login` },
    { name: "register", path: (l) => `/${l}/register` },
    { name: "forgot password", path: (l) => `/${l}/forgot-password` },
    { name: "reset password (no session)", path: (l) => `/${l}/reset-password` },
    { name: "login with a status message", path: (l) => `/${l}/login?status=invalid-input` },
    {
      name: "account (logged in)",
      path: (l) => `/${l}/account`,
      before: async (page, l) => loginPublic(page, l),
    },
  ];
}

test.describe("axe: public pages", () => {
  test("A1 the homepages / (ID) and /en (EN), also with the mobile menu open on the mobile project @smoke", async ({ page }, info) => {
    for (const [path, openLabel] of [["/", "Buka menu"], ["/en", "Open menu"]] as const) {
      await page.goto(path);
      const summary = await runAxe(page);
      auditLine(info, path, summary);
      expect(summary.blocking, `serious/critical violations on ${path}`).toEqual([]);
      if (info.project.name === "mobile") {
        await page.getByRole("button", { name: openLabel }).click();
        await expect(page.locator("#mobile-navigation")).toBeVisible();
        const open = await runAxe(page);
        auditLine(info, `${path} (menu open)`, open);
        expect(open.blocking, `serious/critical violations on ${path} with the menu open`).toEqual([]);
      }
    }
  });

  test("A2 the privacy page in ID and EN @smoke", async ({ page }, info) => {
    for (const locale of ["id", "en"] as const) {
      await page.goto(`/${locale}/privacy`);
      const summary = await runAxe(page);
      auditLine(info, `/${locale}/privacy`, summary);
      expect(summary.blocking, `serious/critical violations on /${locale}/privacy`).toEqual([]);
    }
  });

  test("A5 @join-closed the apply page with the form switch off (closed notice) in ID and EN", async ({ page }, info) => {
    const { join } = facts();
    for (const locale of ["id", "en"] as const) {
      const path = `/${locale}/join/${join.slug[locale]}/apply`;
      await page.goto(path);
      await expect(page.locator("[data-join-closed]"), `${path}: the closed notice`).toHaveCount(1);
      const summary = await runAxe(page);
      auditLine(info, `${path} (switch off)`, summary);
      expect(summary.blocking, `serious/critical violations on ${path} with the switch off`).toEqual([]);
    }
  });

  test("A4 known issue (DECISIONS §2.14 decision 16, PP11): /xx/publications is Next's built-in 404 page, which has no lang attribute; only that one finding is allowed", async ({ page }, info) => {
    await page.goto("/xx/publications");
    const summary = await runAxe(page);
    auditLine(info, "/xx/publications (Next default 404, known issue)", summary);
    expect(summary.blocking.map((line) => line.split(" ")[0])).toEqual(["html-has-lang"]);
  });

  for (const locale of ["id", "en"] as const) {
    test(`A3 every other public page in ${locale.toUpperCase()}`, async ({ page }, info) => {
      // One login, about 16 page visits and an axe run on each: more than the 90 s default on a loaded machine.
      test.setTimeout(300_000);
      const failures: string[] = [];
      for (const item of cases()) {
        if (item.name === "privacy") continue;
        if (item.before) await item.before(page, locale);
        const path = item.path(locale);
        // The account page after the login redirect is already loaded; other pages are visited.
        if (!item.before) await page.goto(path);
        else await page.goto(path);
        await item.shows?.(page, locale);
        const summary = await runAxe(page);
        auditLine(info, `${path} (${item.name})`, summary);
        for (const line of summary.blocking) failures.push(`${path} (${item.name}): ${line}`);
      }
      // Pages that answer through Next's global not-found (no locale layout).
      for (const path of ["/foo"]) {
        await page.goto(path);
        const summary = await runAxe(page);
        auditLine(info, `${path} (global not-found)`, summary);
        for (const line of summary.blocking) failures.push(`${path}: ${line}`);
      }
      expect(failures, "serious/critical violations").toEqual([]);
    });
  }
});

test.describe("keyboard and focus (desktop)", () => {
  test.skip(({ isMobile }) => isMobile, "keyboard checks run on the desktop project");

  test("K1 the skip link is the first tab stop, is visible when focused, and moves to the main content", async ({ page }) => {
    for (const path of ["/id/publications", "/id/privacy", "/en/learning-hub"]) {
      await page.goto(path);
      await page.keyboard.press("Tab");
      const skip = page.locator("a.skip-link");
      await expect(skip, `${path}: skip link focused`).toBeFocused();
      const box = await skip.boundingBox();
      expect(box && box.y >= 0 && box.y + box.height > 0, `${path}: skip link on screen`).toBe(true);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#main$/);
      expect(await page.evaluate(() => location.hash)).toBe("#main");
      await expect(page.locator("main#main")).toHaveCount(1);
    }
  });

  test("K2 the first tab stops of the header and the index each show a focus indicator", async ({ page }) => {
    for (const path of ["/id/publications", "/id/login", "/id/privacy"]) {
      await page.goto(path);
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Tab");
        const active = await page.evaluate(() => {
          const element = document.activeElement;
          return element && element !== document.body ? `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}` : "";
        });
        if (!active) break;
        expect(await hasFocusIndicator(page), `${path} tab ${i + 1} (${active}) has a visible focus indicator`).toBe(true);
      }
    }
  });

  test("K3 search and filters work by keyboard: type, Enter, the filter selects are reachable in order", async ({ page }) => {
    const { pub } = facts();
    await page.goto("/id/publications");
    const box = page.getByRole("searchbox", { name: TEXT.id.search });
    await box.focus();
    await page.keyboard.type(pub.searchWord);
    await page.keyboard.press("Enter");
    await page.waitForURL(/[?&]q=/);
    await expect(page.getByRole("link", { name: pub.title }).first()).toBeVisible();
    await page.getByRole("searchbox", { name: TEXT.id.search }).focus();
    const order: string[] = [];
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      const name = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        return element ? `${element.tagName.toLowerCase()}:${element.getAttribute("name") ?? element.textContent?.trim().slice(0, 20) ?? ""}` : "";
      });
      order.push(name);
      expect(await hasFocusIndicator(page), `filter tab stop ${name}`).toBe(true);
    }
    // The year select only exists when a dated publication matches, so two or three selects come first.
    expect(order.slice(0, 4).join(" ")).toMatch(/^select:\w+ select:\w+( select:\w+)? button:/);
  });

  test("K4 the YouTube play button opens the player with Enter and with Space, and focus moves to the player", async ({ page, context }) => {
    await context.route(/(youtube-nocookie\.com|youtube\.com|ytimg\.com)/, (route) => route.fulfill({ status: 204, body: "" }));
    for (const key of ["Enter", "Space"] as const) {
      await page.goto("/id/learning-hub");
      const play = page.locator("[data-lh-play]").first();
      await play.focus();
      expect(await hasFocusIndicator(page), "play button focus indicator").toBe(true);
      await page.keyboard.press(key);
      const frame = page.locator("iframe[data-lh-iframe]");
      await expect(frame, `${key} opens the player`).toHaveCount(1);
      await expect(frame).toBeFocused();
    }
  });

  test("K5 the login form is completed and submitted by keyboard only, in label order", async ({ page }) => {
    await page.goto("/id/login");
    await page.getByLabel(TEXT.id.email).focus();
    await page.keyboard.type(facts().userEmail);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel(TEXT.id.password, { exact: true })).toBeFocused();
    await page.keyboard.type(process.env.E2E_USER_PASSWORD ?? "");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/id\/account/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("reflow at 320 px (WCAG 1.4.10)", () => {
  test.skip(({ isMobile }) => isMobile, "the 320 px viewport is set here");
  test.use({ viewport: { width: 320, height: 640 } });

  test("Z1 no horizontal scrolling on the public pages", async ({ page }) => {
    const { pub, hub } = facts();
    const paths = ["/", "/en", "/id/publications", "/id/publications?view=grid", `/id/publications/${pub.slug}`, "/id/events", "/en/events", "/id/join", `/id/join/${facts().join.slug.id}/apply`, "/id/learning-hub", `/id/learning-hub/${hub.guide.slug.id}`, "/id/privacy", "/id/login", "/id/register", "/en/publications", "/en/privacy"];
    const wide: string[] = [];
    for (const path of paths) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (overflow > 1) {
        const culprits = await page.evaluate(() =>
          [...document.querySelectorAll("body *")]
            .filter((element) => element.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
            .slice(0, 6)
            .map((element) => `${element.tagName.toLowerCase()}.${String(element.getAttribute("class") ?? "").slice(0, 60)}`),
        );
        wide.push(`${path} (+${overflow}px): ${culprits.join(" | ")}`);
      }
    }
    expect(wide, "pages wider than 320 px").toEqual([]);
  });
});
