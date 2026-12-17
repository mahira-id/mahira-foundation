import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { globalNotFoundProblems, notFoundPageProblems } from "../helpers/publication-pages";

/**
 * HTTP checks of the CMS env gate against a running `next start` (M3-00,
 * M3-01; ENVIRONMENTS §3.1). Started by `bun run test:build-matrix`, once per
 * build mode. No Payload import, so it also runs where the CMS is off.
 *
 * GATE_MODE: off  = CMS env absent         -> /admin, /api/* (preview handlers included),
 *                                             /{id,en}/publications,
 *                                             /{id,en}/publications/{slug},
 *                                             /{id,en}/about (M3-09),
 *                                             /{id,en}/learning-hub[/{slug}] (M3-12) and
 *                                             /{id,en}/events[/{slug}] (M8-02),
 *                                             /{id,en}/join[/{slug}/apply] and
 *                                             POST /api/join/applications (M8-03) 404
 *            prod = VERCEL_ENV=production without CMS env -> same as off, Production robots
 *            prodon = VERCEL_ENV=production + full .env.local (M4 PR-2, DECISIONS
 *                     §2.22 decision 6) -> same as on, except Production robots
 *                     (G9.4) and the first-user guard (G15)
 *            on   = full .env.local        -> /admin reachable, anonymous /api/* 403,
 *                                             anonymous /api/preview 404 without the
 *                                             Draft Mode cookie,
 *                                             /{id,en}/publications 200, unknown or
 *                                             upper-case detail slug: not-found page
 *                                             with noindex (M3-05), the Mahira page
 *                                             since M3-05b
 * `/` (M3-04, DECISIONS §2.7): never sample content (G1); off/prod show the
 * empty notice (G7); on renders the CMS block (G8).
 * SEO (M3-07, DEC-021, DECISIONS §2.13), G9: canonical of `/` on
 * https://mahira.id and `/og/site` in every mode; sitemap only `/` with the
 * CMS off, `/` + both indexes (since M8-02 also both events indexes) on;
 * robots `Allow: /` + Sitemap only in prod
 * (since M4-02 with `Disallow:` for the two download routes),
 * `Disallow: /` in off and on; the index and detail OG images 404 with the
 * CMS off.
 * Global 404 (M3-07 item 9), G10: `/foo` and `/id` answer 404 with the
 * Mahira global 404 page in every mode; links to the publication indexes
 * only in on.
 * Files (M3-08, DECISIONS §2.14): `/api/files/1/download` and
 * `/api/media/file/x` 404 in off/prod (G3.8, G3.9); `/api/media/file/x` and
 * `/api/files/abc/download` 404 + noindex + no-store in on (G4.5, G4.6).
 * Toolkit files (M3-13, DECISIONS §2.17): `/api/learning-hub/files/1/download?locale=id`
 * closed in off and prod (G5.11); an invalid id or no locale 404 in on (G4.8, G4.9).
 * Accounts (M5-02, DECISIONS §2.18), G11, by AUTH_GATE_MODE (off or on;
 * the build matrix sets it per mode): see the describe block below. G12
 * (account UI): the account pages and the header link, on and off.
 * M4 PR-2: G15 first-user guard in prodon; G16 `X-Robots-Tag: noindex` on
 * `/admin` answers with the CMS on (SECURITY-REVIEW-M4 §5 O2); G17
 * `/api/keepalive` (M4-04) closed with the CMS off, 401 without the cron
 * secret with it on.
 * TEST_BASE_URL defaults to http://localhost:3100.
 */
const MODE = process.env.GATE_MODE ?? "";
const AUTH_MODE = process.env.AUTH_GATE_MODE ?? "";
/** CMS on: `on` and, since M4 PR-2, Production with the full env (`prodon`). */
const CMS_ON = MODE === "on" || MODE === "prodon";
/** CMS off: `off` and Production without CMS env (`prod`). */
const CMS_OFF = MODE === "off" || MODE === "prod";
/** VERCEL_ENV=production: robots allow crawling (M3-07). */
const PRODUCTION = MODE === "prod" || MODE === "prodon";
const BASE_URL = (process.env.TEST_BASE_URL ?? "http://localhost:3100").replace(/\/+$/, "");

/** Texts of the removed sample homepage content (M3-04); none may appear on `/`. */
const SAMPLE_TEXTS = [
  "Transisi Energi yang Adil",
  "Tim Riset",
  "Learning Hub",
  "Katalog 2026",
  "Enam bidang kerja",
  "Perlu akun",
  "Membaca Data Energi",
];

/**
 * Digest of notFound() in the streamed RSC data (Next 16.4.4). The visible
 * not-found text is in every page's payload, so it proves nothing; this
 * digest is only there when notFound() was thrown.
 */
const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";

type Page = { status: number; location: string; body: string; headers: Headers | null };

async function request(method: string, path: string, headers: Record<string, string> = {}): Promise<Page> {
  try {
    const response = await fetch(`${BASE_URL}${path}`, { method, headers, redirect: "manual" });
    return {
      status: response.status,
      location: response.headers.get("location") ?? "",
      body: await response.text(),
      headers: response.headers,
    };
  } catch {
    return { status: 0, location: "", body: "", headers: null };
  }
}

function assertClosed(result: Page, label: string): void {
  assert.equal(result.status, 404, `${label}: expected 404 (CMS off)`);
  assert.equal(result.headers?.get("x-robots-tag"), "noindex", `${label}: X-Robots-Tag`);
  assert.equal(result.headers?.get("cache-control"), "no-store", `${label}: Cache-Control`);
}

test("GATE_MODE is off, on, prod or prodon; AUTH_GATE_MODE is off or on", () => {
  assert.equal(["off", "on", "prod", "prodon"].includes(MODE), true, "set GATE_MODE to off, on, prod or prodon");
  assert.equal(["off", "on"].includes(AUTH_MODE), true, "set AUTH_GATE_MODE to off or on");
});

// M5-02 (DECISIONS §2.18 decisions 4, 5, 13): the account env gate. Off
// (no publishable key; since M4 PR-2 in Production too): every account page and
// handler answers the closed 404 of proxy.ts, also for POST. On: the
// account page without a session goes to the login page (307, private
// no-store), a handler POST without an Origin is 403, a bare email link
// goes to login `link-invalid`, and a GET to a POST handler is 405. The
// pages themselves are checked in G12 (account UI).
describe(`account env gate over HTTP (AUTH_GATE_MODE=${AUTH_MODE || "unset"})`, () => {
  if (AUTH_MODE === "off") {
    const rows: Array<[string, string]> = [
      ["GET", "/id/login"],
      ["GET", "/en/register"],
      ["GET", "/id/forgot-password"],
      ["GET", "/en/reset-password"],
      ["GET", "/id/account"],
      ["GET", "/en/account"],
      ["GET", "/id/auth/confirm?token_hash=gate-check-hash&type=email"],
      ["POST", "/id/auth/login"],
      ["POST", "/en/auth/logout"],
    ];
    for (const [index, [method, path]] of rows.entries()) {
      test(`G11.${index + 1} ${method} ${path} with accounts off: 404, noindex, no-store`, async () => {
        const result = await request(method, path, method === "POST" ? { Origin: BASE_URL } : {});
        assertClosed(result, `${method} ${path}`);
        assert.deepEqual(result.headers?.getSetCookie() ?? [], [], `${method} ${path}: Set-Cookie`);
      });
    }
  }

  if (AUTH_MODE === "on") {
    for (const [index, locale] of ["id", "en"].entries()) {
      test(`G11.${index + 1} GET /${locale}/account without a session: 307 to /${locale}/login, private no-store, noindex`, async () => {
        const result = await request("GET", `/${locale}/account`);
        assert.equal(result.status, 307, `GET /${locale}/account`);
        assert.equal(new URL(result.location, BASE_URL).pathname, `/${locale}/login`, "Location");
        assert.equal(new URL(result.location, BASE_URL).search, "", "no query in the login target");
        assert.match(result.headers?.get("cache-control") ?? "", /private/, "Cache-Control private");
        assert.match(result.headers?.get("cache-control") ?? "", /no-store/, "Cache-Control no-store");
        assert.equal(result.headers?.get("x-robots-tag"), "noindex", "X-Robots-Tag");
      });
    }
    test("G11.3 POST /id/auth/login without an Origin header: 403, no cookie", async () => {
      const result = await request("POST", "/id/auth/login", { "Content-Type": "application/x-www-form-urlencoded" });
      assert.equal(result.status, 403);
      assert.deepEqual(result.headers?.getSetCookie() ?? [], [], "Set-Cookie");
      assert.equal(result.headers?.get("x-robots-tag"), "noindex", "X-Robots-Tag");
    });
    test("G11.4 GET /id/auth/confirm without a token: 303 to /id/login?status=link-invalid, private no-store", async () => {
      const result = await request("GET", "/id/auth/confirm");
      assert.equal(result.status, 303);
      const target = new URL(result.location, BASE_URL);
      assert.equal(`${target.pathname}${target.search}`, "/id/login?status=link-invalid", "Location");
      assert.match(result.headers?.get("cache-control") ?? "", /no-store/, "Cache-Control");
    });
    test("G11.5 GET /id/auth/login (a POST-only handler): 405", async () => {
      assert.equal((await request("GET", "/id/auth/login")).status, 405);
    });
  }
});

// M5-02 account UI (DECISIONS §2.18 decision 13), G12, by AUTH_GATE_MODE. On:
// the four public account pages answer 200 with robots noindex and a form
// that posts to its handler, and the header links "Akun" / "Account" to the
// account page from `/` and the publication index. Off (also with the CMS on,
// and in production): no page shows an account link.
describe(`account pages over HTTP (AUTH_GATE_MODE=${AUTH_MODE || "unset"})`, () => {
  const ACCOUNT_LINK = /data-header-account|href="\/(?:id|en)\/account"/;

  if (AUTH_MODE === "on") {
    const forms: Array<[string, string, string[]]> = [
      ["login", "login", ["email", "password"]],
      ["register", "register", ["email", "password", "password_confirm"]],
      ["forgot-password", "forgot-password", ["email"]],
      ["reset-password", "reset-password", ["password", "password_confirm"]],
    ];
    let index = 0;
    for (const locale of ["id", "en"]) {
      for (const [page, handler, fields] of forms) {
        index += 1;
        test(`G12.${index} GET /${locale}/${page}: 200, noindex, form to /${locale}/auth/${handler}`, async () => {
          const result = await request("GET", `/${locale}/${page}`);
          assert.equal(result.status, 200, `GET /${locale}/${page}`);
          assert.match(result.body, /<meta name="robots" content="noindex[^"]*"/, "robots noindex");
          assert.equal(result.body.includes(`<html lang="${locale}"`), true, "html lang");
          assert.equal(result.body.includes(`action="/${locale}/auth/${handler}"`), true, "form action");
          for (const field of fields) assert.equal(result.body.includes(`name="${field}"`), true, `field ${field}`);
          assert.equal(result.body.includes("supabase.co"), false, "no Supabase host in the HTML");
        });
      }
    }
    for (const [offset, [path, href]] of [
      ["/", "/id/account"],
      ["/id/publications", "/id/account"],
      ["/en/publications", "/en/account"],
    ].entries()) {
      test(`G12.${index + offset + 1} GET ${path}: header link to ${href}`, async () => {
        const result = await request("GET", path);
        assert.equal(result.status, 200, `GET ${path}`);
        assert.equal(result.body.includes(`href="${href}"`), true, `link to ${href}`);
        assert.equal(result.body.includes("data-header-account"), true, "header account link marker");
      });
    }
  }

  if (AUTH_MODE === "off") {
    const paths = CMS_ON ? ["/", "/id/publications", "/en/publications"] : ["/"];
    for (const [offset, path] of paths.entries()) {
      test(`G12.${offset + 1} GET ${path} with accounts off: no account link`, async () => {
        const result = await request("GET", path);
        assert.equal(result.status, 200, `GET ${path}`);
        assert.equal(ACCOUNT_LINK.test(result.body), false, "an account link");
      });
    }
  }
});

describe(`env gate over HTTP (GATE_MODE=${MODE || "unset"})`, () => {
  test("G1 GET /: 200, headline, lang id, no 'segera' marker, the switcher links /en (not /en/publications), no sample content", async (t) => {
    t.diagnostic(`base ${BASE_URL}`);
    const home = await request("GET", "/");
    assert.equal(home.status, 200);
    assert.equal(home.body.includes("Riset untuk"), true, 'homepage headline "Riset untuk"');
    assert.equal(home.body.includes('<html lang="id"'), true, '<html lang="id">');
    // Owner 2026-12-17 request 5: the English homepage /en exists, so the "segera" marker is gone and the switcher links it.
    assert.equal(home.body.includes("segera"), false, 'no "segera" marker (R3.b)');
    assert.equal(/<a[^>]*href="\/en"[^>]*hreflang="en"/i.test(home.body), true, "switcher link to /en");
    assert.equal(home.body.includes('href="/en/publications"'), false, "no /en/publications link on / (R3.b)");
    // M3-04 (DECISIONS §2.7 P1, P2, P8): no sample publication, author, topic,
    // Learning Hub block or menu item. Case-sensitive: the metadata keyword
    // "learning hub" (app/(site)/layout.tsx) stays; M3-07 left the keywords as they were.
    // M3-12 (DECISIONS §2.16 decision 11A, §2.7 P2 A) as changed by M8-01
    // (§2.27 request 6): the "Learning Hub" menu items (header and footer,
    // `data-nav-item="learning-hub"`) show whenever the CMS is on, also
    // without content; with the CMS off (off, prod) they do not appear. The
    // old homepage block (`data-home-learning-hub`) was removed on
    // 2026-12-16 (§2.27 answer 3): "Mulai dari sini" is the only block.
    assert.equal(home.body.includes("data-home-learning-hub"), false, "the old Learning Hub block is gone from /");
    const menuCount = home.body.match(/data-nav-item="learning-hub"/g)?.length ?? 0;
    assert.equal(menuCount >= 2, CMS_ON, `Learning Hub menu items (header and footer) on / with the CMS ${CMS_ON ? "on" : "off"}: ${menuCount}`);
    for (const sample of SAMPLE_TEXTS) {
      if (sample === "Learning Hub" && CMS_ON) continue;
      assert.equal(home.body.includes(sample), false, `sample text "${sample}" on /`);
    }
    if (CMS_ON) {
      assert.equal(home.body.includes('href="/id/learning-hub"'), true, "menu links to /id/learning-hub");
    } else {
      assert.equal(home.body.includes("/learning-hub"), false, "no Learning Hub link on / with the CMS off");
    }
  });

  test("G1.en GET /en: 200, English headline, lang en, canonical /en, hreflang / ↔ /en with x-default /, the switcher links /, no 'segera' marker", async () => {
    const home = await request("GET", "/en");
    assert.equal(home.status, 200, "GET /en (proxy.ts does not match it; it answers in every mode)");
    assert.equal(home.body.includes("Research for a fairer"), true, 'English headline "Research for a fairer"');
    assert.equal(home.body.includes('<html lang="en"'), true, '<html lang="en">');
    assert.equal(home.body.includes("segera"), false, 'no "segera" marker');
    assert.equal(/<link rel="canonical" href="https:\/\/mahira\.id\/en"/i.test(home.body), true, "canonical /en");
    assert.equal(/<meta property="og:locale" content="en_GB"/.test(home.body), true, "og:locale en_GB");
    for (const [code, href] of [["id", "https://mahira\\.id/?"], ["en", "https://mahira\\.id/en"], ["x-default", "https://mahira\\.id/?"]]) {
      assert.match(home.body, new RegExp(`<link rel="alternate" hreflang="${code}" href="${href}"`, "i"), `hreflang ${code}`);
    }
    assert.equal(/<a[^>]*href="\/"[^>]*hreflang="id"/i.test(home.body), true, "switcher link to /");
    assert.equal(home.body.includes('href="/id/publications"'), false, "no Indonesian index link on /en");
  });

  test("G1.id GET /id: still 404 (bare locale, DEC-005)", async () => {
    assert.equal((await request("GET", "/id")).status, 404);
  });

  if (CMS_OFF) {
    test("G7.en GET /en with the CMS off: the English empty notice and Coming Soon skeleton cards, like /", async () => {
      const home = await request("GET", "/en");
      assert.equal(home.status, 200);
      assert.equal(home.body.includes('data-home-notice="empty"'), true, 'data-home-notice="empty"');
      assert.equal(home.body.includes("No publications have been published in English yet"), true, "English empty notice");
      const skeletons = home.body.match(/data-home-start-skeleton(?![-\w])/g)?.length ?? 0;
      assert.equal(skeletons >= 3 && (home.body.match(/Coming Soon/g) ?? []).length >= skeletons, true, `Coming Soon skeleton cards: ${skeletons}`);
      for (const marker of ["data-home-lead", 'href="/en/publications"', "Segera Hadir"]) {
        assert.equal(home.body.includes(marker), false, `${marker} on /en with the CMS off`);
      }
    });

    test("G7 GET / with the CMS off: empty notice, no CMS blocks, no /id/publications link", async () => {
      const home = await request("GET", "/");
      assert.equal(home.status, 200);
      assert.equal(home.body.includes('data-home-notice="empty"'), true, 'data-home-notice="empty"');
      assert.equal(home.body.includes("Belum ada publikasi yang terbit"), true, "empty notice text (P1 A)");
      // Owner 2026-12-16 item 1: the three skeleton cards of "Mulai dari sini" say "Segera Hadir"; item 8: the header has no CTA.
      const skeletons = home.body.match(/data-home-start-skeleton(?![-\w])/g)?.length ?? 0;
      assert.equal(skeletons >= 3 && skeletons % 3 === 0, true, `skeleton cards (a multiple of 3: fallback and streamed result): ${skeletons}`);
      assert.equal((home.body.match(/Segera Hadir/g) ?? []).length >= skeletons, true, '"Segera Hadir" in each skeleton card');
      assert.equal(/<header[^>]*>[\s\S]*?<\/header>/.exec(home.body)?.[0].includes("Jelajahi publikasi"), false, "no header CTA");
      for (const marker of ["data-home-lead", "data-home-latest", "data-home-topic", 'href="/id/publications"']) {
        assert.equal(home.body.includes(marker), false, `${marker} on / with the CMS off`);
      }
    });
  }

  if (CMS_ON) {
    test("G8 GET / with the CMS on: the CMS block is rendered (lead or notice)", async () => {
      const home = await request("GET", "/");
      assert.equal(home.status, 200);
      assert.equal(
        home.body.includes("data-home-lead=") || home.body.includes("data-home-notice="),
        true,
        "data-home-lead= or data-home-notice= on /",
      );
    });
  }

  // G2.4–G2.6 (Owner 2026-11-30): the new icon files and the manifest route
  // are reachable in every mode, outside the CMS gate.
  for (const [index, path] of [
    "/robots.txt",
    "/icon.svg",
    "/favicon.ico",
    "/icon1.png",
    "/apple-icon.png",
    "/manifest.webmanifest",
  ].entries()) {
    test(`G2.${index + 1} GET ${path}: 200`, async () => {
      assert.equal((await request("GET", path)).status, 200);
    });
  }

  // M4-02 security review (Owner answer 9 to the M4 PR-1 plan): next.config.ts
  // headers on pages, metadata files, the admin and an app route; no X-Powered-By.
  const SECURITY_HEADERS: Record<string, string> = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "DENY",
    "content-security-policy": "frame-ancestors 'none'",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  };
  const headerPaths = CMS_ON ? ["/", "/robots.txt", "/admin/login", "/id/publications", "/api/files/abc/download"] : ["/", "/robots.txt"];
  for (const [index, path] of headerPaths.entries()) {
    test(`G13.${index + 1} GET ${path}: security headers, no X-Powered-By`, async () => {
      const result = await request("GET", path);
      assert.notEqual(result.status, 0, `GET ${path} reached the server`);
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
        assert.equal(result.headers?.get(name), value, `${path}: ${name}`);
      }
      assert.equal(result.headers?.get("x-powered-by"), null, `${path}: X-Powered-By`);
    });
  }
  if (CMS_OFF) {
    test("G13.3 the proxy's closed 404 (GET /admin): which security headers it carries (OBSERVED), no X-Powered-By", async (t) => {
      const result = await request("GET", "/admin");
      assertClosed(result, "GET /admin");
      const present = Object.keys(SECURITY_HEADERS).filter((name) => result.headers?.get(name) === SECURITY_HEADERS[name]);
      t.diagnostic(`OBSERVED security headers on the proxy 404: ${present.length}/5 (${present.join(", ") || "none"})`);
      assert.equal(result.headers?.get("x-powered-by"), null, "X-Powered-By");
    });
  }

  if (CMS_OFF) {
    const rows: Array<[string, string]> = [
      ["GET", "/admin"],
      ["GET", "/admin/login"],
      ["GET", "/api/publications"],
      ["GET", "/api/users"],
      ["POST", "/admin"],
      // M3-05 (DECISIONS §2.11 P11 A): the staff preview handlers are closed too.
      ["GET", "/api/preview?id=1"],
      ["POST", "/api/preview/exit"],
      // M3-08 (DECISIONS §2.14 items 6, 10): the file download and the media file path.
      ["GET", "/api/files/1/download"],
      ["GET", "/api/media/file/x"],
      // M3-11 (DECISIONS §2.16 decision 12A): the guide preview entry.
      ["GET", "/api/preview?resource=1&locale=id"],
      // M4-02 (DECISIONS §2.22 decision 6): Payload's first-user page and its
      // endpoint; in prod the first-user guard of proxy.ts closes them too.
      ["GET", "/admin/create-first-user"],
      ["POST", "/api/users/first-register"],
      // M8-03 (DECISIONS §2.27): the Join form endpoint.
      ["POST", "/api/join/applications"],
    ];
    for (const [index, [method, path]] of rows.entries()) {
      test(`G3.${index + 1} ${method} ${path}: 404, noindex, no-store`, async () => {
        assertClosed(await request(method, path), `${method} ${path}`);
      });
    }
    // G5.3/G5.4 (M3-05, DECISIONS §2.11 P14 A): detail URLs are closed too.
    // G5.5/G5.6 (M3-09, DECISIONS §2.15 decision 1): the About pages are CMS-backed and closed as well.
    // G5.7–G5.10 (M3-12, DECISIONS §2.16 decision 7A): the Learning Hub catalog and detail pages too.
    const closedPages = [
      "/id/publications",
      "/en/publications",
      "/id/publications/gate-check",
      "/en/publications/gate-check",
      "/id/about",
      "/en/about",
      "/id/learning-hub",
      "/en/learning-hub",
      "/id/learning-hub/gate-check",
      "/en/learning-hub/gate-check",
      // G5.11 (M3-13, DECISIONS §2.17 decision 5A): the toolkit file download.
      "/api/learning-hub/files/1/download?locale=id",
      // G5.12–G5.15 (M8-02, DECISIONS §2.27): the events index and event pages.
      "/id/events",
      "/en/events",
      "/id/events/gate-check",
      "/en/events/gate-check",
      // G5.16–G5.19 (M8-03, DECISIONS §2.27): the Join index and apply pages.
      "/id/join",
      "/en/join",
      "/id/join/gate-check/apply",
      "/en/join/gate-check/apply",
    ];
    for (const [index, path] of closedPages.entries()) {
      test(`G5.${index + 1} GET ${path}: 404, noindex, no-store`, async () => {
        assertClosed(await request("GET", path), `GET ${path}`);
      });
    }
  }

  // M3-07 (DEC-021, DECISIONS §2.13): sitemap, robots, generated OG images and the homepage canonical per gate mode.
  test("G9.1 GET / canonical https://mahira.id and og:image /og/site", async () => {
    const home = await request("GET", "/");
    assert.match(home.body, /<link rel="canonical" href="https:\/\/mahira\.id\/?"/, "canonical of /");
    assert.match(home.body, /<meta property="og:image" content="https:\/\/mahira\.id\/og\/site"/, "og:image of /");
  });

  test("G9.2 GET /og/site: 200 image/png", async () => {
    const image = await request("GET", "/og/site");
    assert.equal(image.status, 200);
    assert.equal(image.headers?.get("content-type"), "image/png");
  });

  test(`G9.3 GET /sitemap.xml: ${CMS_ON ? "/, /en, both indexes and more" : "https://mahira.id/, /en and the privacy page"}`, async () => {
    const sitemap = await request("GET", "/sitemap.xml");
    assert.equal(sitemap.status, 200);
    const locs = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    if (CMS_ON) {
      // M8-02 (DECISIONS §2.27): the events index of both locales, listed while the CMS is on, also without events.
      for (const url of [
        "https://mahira.id/",
        "https://mahira.id/en",
        "https://mahira.id/id/publications",
        "https://mahira.id/en/publications",
        "https://mahira.id/id/events",
        "https://mahira.id/en/events",
      ]) {
        assert.equal(locs.includes(url), true, `sitemap lists ${url}`);
      }
    } else {
      // DECISIONS §2.29 item 2: the static privacy page of both locales is listed in every mode.
      // Owner 2026-12-17 request 5: the English homepage /en follows / in every mode.
      assert.deepEqual(locs, ["https://mahira.id/", "https://mahira.id/en", "https://mahira.id/id/privacy", "https://mahira.id/en/privacy"], "sitemap with the CMS off");
    }
    assert.deepEqual(locs.slice(-2), ["https://mahira.id/id/privacy", "https://mahira.id/en/privacy"], "the privacy page comes last");
  });

  test(`G9.4 GET /robots.txt: ${PRODUCTION ? "Allow: / + download Disallows + Sitemap" : "Disallow: /, no Sitemap"}`, async () => {
    const robots = await request("GET", "/robots.txt");
    assert.equal(robots.status, 200);
    if (PRODUCTION) {
      assert.match(robots.body, /User-Agent: \*\s+Allow: \/\s/, "Allow: / on Production");
      // M4-02 (DECISIONS §2.22 decision 16, Owner answer 6): exactly the two download routes.
      const disallows = [...robots.body.matchAll(/^Disallow: (.*)$/gm)].map((match) => match[1]);
      assert.deepEqual(disallows, ["/api/files/", "/api/learning-hub/files/"], "Disallow lines on Production");
      assert.match(robots.body, /^Sitemap: https:\/\/mahira\.id\/sitemap\.xml$/m, "Sitemap line on Production");
    } else {
      assert.match(robots.body, /User-Agent: \*\s+Disallow: \/\s/, "Disallow: / outside Production");
      assert.equal(/Sitemap:/i.test(robots.body), false, "a Sitemap line outside Production");
    }
  });

  // M4-02 (DECISIONS §2.22 decision 9; Owner answer 1 to the PR-1 plan): the privacy page is static and
  // live in every mode, Production included. Since DECISIONS §2.29 (DEC-020 Accepted for MVP) it is final:
  // no draft label, indexable with a self canonical and hreflang, listed in the sitemap in every mode, and it
  // names the controller, the contact and every processor. The homepage footer links to it in every mode.
  for (const [locale, title, updated] of [
    ["id", "Kebijakan privasi", "Terakhir diperbarui: 16 Desember 2026"],
    ["en", "Privacy policy", "Last updated: 16 December 2026"],
  ] as const) {
    test(`G14.${locale} GET /${locale}/privacy: 200, final text, indexable, canonical, processors, in the sitemap`, async () => {
      const result = await request("GET", `/${locale}/privacy`);
      assert.equal(result.status, 200, `/${locale}/privacy: HTTP ${result.status}`);
      assert.equal(result.body.includes("data-privacy-draft"), false, "no draft marker");
      assert.equal(/belum disetujui reviewer hukum|not yet approved by legal review|\(draf\)|\(draft\)/.test(result.body), false, "no draft wording");
      assert.equal(result.body.includes(`<title>${title} — Mahira Indonesia Development</title>`), true, "title");
      assert.equal(result.body.includes(updated), true, "date of the text");
      assert.equal(/<meta name="robots"/.test(result.body), false, "no robots meta: indexable");
      assert.match(result.body, new RegExp(`<link rel="canonical" href="https://mahira\\.id/${locale}/privacy"`), "self canonical");
      for (const code of ["id", "en"]) {
        assert.match(result.body, new RegExp(`<link rel="alternate" hreflang="${code}" href="https://mahira\\.id/${code}/privacy"`, "i"), `hreflang ${code}`);
      }
      for (const name of ["Mahira Indonesia Development", "privacy@mahira.id", "Supabase", "Vercel", "Resend", "Cloudflare", "UptimeRobot", "eu-central-1", "eu-west-1", "ap-northeast-1", "dub1"]) {
        assert.equal(result.body.includes(name), true, `${name} on the page`);
      }
      const sitemap = await request("GET", "/sitemap.xml");
      assert.equal(sitemap.body.includes(`<loc>https://mahira.id/${locale}/privacy</loc>`), true, "the sitemap lists the privacy page");
    });
  }

  test("G14.3 the homepage footer links to /id/privacy in every mode", async () => {
    const home = await request("GET", "/");
    assert.equal(home.status, 200);
    assert.match(home.body, /<a[^>]*data-footer-privacy[^>]*href="\/id\/privacy"|<a[^>]*href="\/id\/privacy"[^>]*data-footer-privacy/, "footer link");
  });

  // M8-01 (DECISIONS §2.27, Owner answer 2 of 2026-12-16): the locale pages have the footer in every mode.
  // It is in the page locale; with the CMS off only "Beranda" / "Home" is listed (the other pages answer 404);
  // since the English homepage (Owner 2026-12-17 request 5) "Home" on English pages opens /en, so no hrefLang.
  for (const locale of ["id", "en"] as const) {
    test(`G14.4.${locale} GET /${locale}/privacy: footer in ${locale}, privacy link, ${CMS_ON ? "page links" : "no page links"}, home item to the locale's homepage`, async () => {
      const result = await request("GET", `/${locale}/privacy`);
      assert.equal(result.status, 200);
      const footers = [...result.body.matchAll(/<footer\s[^>]*data-site-footer="([^"]+)"[^>]*>([\s\S]*?)<\/footer>/g)];
      assert.equal(footers.length >= 1, true, "footer present");
      for (const footer of footers) assert.equal(footer[1], locale, "footer locale");
      const html = footers[footers.length - 1]?.[2] ?? "";
      assert.equal(html.includes(locale === "id" ? "Seluruh hak cipta" : "All rights reserved"), true, "copyright line in the page locale");
      assert.equal(html.includes(`href="/${locale}/privacy"`), true, "privacy link in the page locale");
      const homeTag = /<a\s[^>]*data-nav-item="home"[^>]*>/.exec(html)?.[0] ?? "";
      assert.equal(homeTag.includes(locale === "id" ? 'href="/"' : 'href="/en"'), true, `home item: ${homeTag}`);
      assert.equal(/hreflang/i.test(homeTag), false, `hrefLang on the home item of /${locale}: ${homeTag}`);
      assert.equal(html.includes(`href="/${locale}/publications"`), CMS_ON, "publication index link only with the CMS on");
      assert.equal(html.includes(`href="/${locale}/learning-hub"`), CMS_ON, "Learning Hub link only with the CMS on");
      assert.equal(html.includes("segera"), false, "the language note belongs to the homepage footer only");
    });
  }
  if (CMS_OFF) {
    for (const [index, path] of ["/og/id/publications", "/og/en/publications/gate-check"].entries()) {
      test(`G9.${index + 5} GET ${path} with the CMS off: 404`, async () => {
        assert.equal((await request("GET", path)).status, 404);
      });
    }
  }

  // M3-07 item 9 (DECISIONS §2.13): URLs that match no route get the Mahira
  // global 404 page; it links the publication indexes only while the CMS is
  // on, because proxy.ts answers 404 for them when it is off.
  for (const [index, path] of ["/foo", "/id"].entries()) {
    test(`G10.${index + 1} GET ${path}: 404 + Mahira global 404 page ${CMS_ON ? "with" : "without"} index links`, async () => {
      const result = await request("GET", path);
      assert.equal(result.status, 404, `GET ${path}`);
      assert.equal(/<meta name="robots" content="noindex[^"]*"/.test(result.body), true, `robots noindex on ${path}`);
      assert.deepEqual(globalNotFoundProblems(result.body, CMS_ON), [], `global 404 page on ${path}`);
    });
  }

  if (CMS_ON) {
    for (const [index, locale] of ["id", "en"].entries()) {
      test(`G6.${index + 1} GET /${locale}/publications: 200 with <html lang="${locale}">`, async () => {
        const result = await request("GET", `/${locale}/publications`);
        assert.equal(result.status, 200);
        assert.equal(result.body.includes(`<html lang="${locale}"`), true, `<html lang="${locale}">`);
      });
    }
    // M3-05 (DECISIONS §2.11 P7 A as amended 2026-11-13): a slug without a
    // published + public record, or not matching the slug pattern, gets the
    // not-found page with robots noindex. Next 16.4.4 sends the route's static
    // shell first, so the status is 200 (404 is accepted too).
    for (const [index, path] of ["/id/publications/gate-no-such-slug", "/id/publications/Gate-Upper"].entries()) {
      test(`G6.${index + 3} GET ${path}: Mahira not-found page with noindex`, async (t) => {
        const result = await request("GET", path);
        t.diagnostic(`GET ${path}: HTTP ${result.status}`);
        assert.equal(result.status === 200 || result.status === 404, true, `GET ${path} answered ${result.status}`);
        assert.equal(/<meta name="robots" content="noindex[^"]*"/.test(result.body), true, `robots noindex on ${path}`);
        assert.equal(result.body.includes(NOT_FOUND_DIGEST), true, `notFound() digest on ${path}`);
        assert.equal(result.body.includes("data-publication-detail"), false, `data-publication-detail on ${path}`);
        // M3-05b: the Mahira not-found page in Indonesian (app/[locale]/not-found.tsx).
        assert.deepEqual(notFoundPageProblems(result.body, "id"), [], `Mahira not-found page on ${path}`);
      });
    }
    test("G4.1 GET /admin: 200 or redirect to /admin/login", async () => {
      const admin = await request("GET", "/admin");
      const redirectsToLogin = [302, 303, 307, 308].includes(admin.status) && admin.location.includes("/admin/login");
      assert.equal(admin.status === 200 || redirectsToLogin, true, `GET /admin answered ${admin.status}`);
    });
    for (const [index, path] of ["/api/publications", "/api/users"].entries()) {
      test(`G4.${index + 2} GET ${path}: 403 anonymous`, async () => {
        assert.equal((await request("GET", path)).status, 403);
      });
    }
    // M3-05 (DECISIONS §2.11 P11 A): without a staff session the preview
    // handler answers 404 and never sets the Draft Mode cookie.
    // G4.7 (M3-11, DECISIONS §2.16 decision 12A): the guide preview entry, same contract.
    for (const [index, path] of [
      [4, "/api/preview?id=1"],
      [7, "/api/preview?resource=1&locale=id"],
    ] as const) {
      test(`G4.${index} GET ${path} anonymous: 404, noindex, no-store, no __prerender_bypass`, async () => {
        const result = await request("GET", path);
        assert.equal(result.status, 404, `GET ${path} anonymous`);
        assert.equal(result.headers?.get("x-robots-tag"), "noindex", "X-Robots-Tag");
        assert.equal(result.headers?.get("cache-control"), "no-store", "Cache-Control");
        const cookies = result.headers?.getSetCookie() ?? [];
        assert.equal(cookies.some((cookie) => cookie.startsWith("__prerender_bypass=")), false, "__prerender_bypass set");
      });
    }
    // G6.5 (M3-12): an unknown guide slug gets the Mahira not-found page with noindex (data-independent).
    test("G6.5 GET /id/learning-hub/gate-no-such-slug: Mahira not-found page with noindex", async (t) => {
      const path = "/id/learning-hub/gate-no-such-slug";
      const result = await request("GET", path);
      t.diagnostic(`GET ${path}: HTTP ${result.status}`);
      assert.equal(result.status === 200 || result.status === 404, true, `GET ${path} answered ${result.status}`);
      assert.equal(/<meta name="robots" content="noindex[^"]*"/.test(result.body), true, `robots noindex on ${path}`);
      assert.equal(result.body.includes(NOT_FOUND_DIGEST), true, `notFound() digest on ${path}`);
      assert.equal(result.body.includes('data-lh-page="guide"'), false, `guide page on ${path}`);
      assert.deepEqual(notFoundPageProblems(result.body, "id"), [], `Mahira not-found page on ${path}`);
    });
    // M3-08 (DECISIONS §2.14 items 6, 10): an invalid file id and the media
    // file path answer 404 + noindex + no-store with the CMS on as well.
    for (const [index, path] of ["/api/media/file/x", "/api/files/abc/download"].entries()) {
      test(`G4.${index + 5} GET ${path} with the CMS on: 404, noindex, no-store`, async () => {
        const result = await request("GET", path);
        assert.equal(result.status, 404, `GET ${path}`);
        assert.equal(result.headers?.get("x-robots-tag"), "noindex", `${path}: X-Robots-Tag`);
        assert.equal(result.headers?.get("cache-control"), "no-store", `${path}: Cache-Control`);
        assert.equal(result.location, "", `${path}: Location`);
      });
    }
    // M3-13 (DECISIONS §2.17 decision 5A): the toolkit download with an invalid id
    // or without a locale answers the same 404 with the CMS on (no database read).
    for (const [index, path] of ["/api/learning-hub/files/abc/download?locale=id", "/api/learning-hub/files/1/download"].entries()) {
      test(`G4.${index + 8} GET ${path} with the CMS on: 404, noindex, no-store`, async () => {
        const result = await request("GET", path);
        assert.equal(result.status, 404, `GET ${path}`);
        assert.equal(result.headers?.get("x-robots-tag"), "noindex", `${path}: X-Robots-Tag`);
        assert.equal(result.headers?.get("cache-control"), "no-store", `${path}: Cache-Control`);
        assert.equal(result.location, "", `${path}: Location`);
      });
    }
    // M8-03 (DECISIONS §2.27): the Join form endpoint refuses a POST without
    // a same-origin Origin header before it reads the body or the database.
    test("G4.10 POST /api/join/applications without Origin with the CMS on: 403, noindex, no-store, no Location", async () => {
      const result = await request("POST", "/api/join/applications");
      assert.equal(result.status, 403, "POST /api/join/applications");
      assert.equal(result.headers?.get("x-robots-tag"), "noindex", "X-Robots-Tag");
      assert.equal(result.headers?.get("cache-control"), "no-store", "Cache-Control");
      assert.equal(result.location, "", "Location");
    });
  }

  // M4 PR-2 (DECISIONS §2.22 decision 6): Production with the CMS on. The
  // first-user page and its endpoint stay closed by the proxy's guard.
  if (MODE === "prodon") {
    for (const [index, [method, path]] of [
      ["GET", "/admin/create-first-user"],
      ["POST", "/api/users/first-register"],
    ].entries()) {
      test(`G15.${index + 1} ${method} ${path} in Production with the CMS on: closed 404`, async () => {
        assertClosed(await request(method, path, method === "POST" ? { "Content-Type": "application/json" } : {}), `${method} ${path}`);
      });
    }
  }

  // M4-04 (DECISIONS §2.23 decision 13): the keep-alive route is behind the
  // CMS gate and, with the CMS on, answers 401 without the cron secret (the
  // build matrix sets no CRON_SECRET, so every bearer is wrong).
  if (CMS_OFF) {
    test("G17.1 GET /api/keepalive with the CMS off: closed 404, also with a bearer", async () => {
      assertClosed(await request("GET", "/api/keepalive"), "GET /api/keepalive");
      assertClosed(await request("GET", "/api/keepalive", { Authorization: "Bearer gate-check" }), "GET /api/keepalive with a bearer");
    });
  }
  if (CMS_ON) {
    for (const [index, headers] of ([{}, { Authorization: "Bearer gate-check" }] as Array<Record<string, string>>).entries()) {
      test(`G17.${index + 1} GET /api/keepalive ${index === 0 ? "without a header" : "with a wrong bearer"}: 401, no-store, noindex`, async () => {
        const result = await request("GET", "/api/keepalive", headers);
        assert.equal(result.status, 401, "GET /api/keepalive");
        assert.equal(result.headers?.get("cache-control"), "no-store", "Cache-Control");
        assert.equal(result.headers?.get("x-robots-tag"), "noindex", "X-Robots-Tag");
      });
    }
  }

  // M4 PR-2 (SECURITY-REVIEW-M4 §5 O2): /admin answers carry X-Robots-Tag noindex while the CMS is on.
  if (CMS_ON) {
    test("G16.1 GET /admin/login: 200 with X-Robots-Tag noindex", async () => {
      const result = await request("GET", "/admin/login");
      assert.equal(result.status, 200, "GET /admin/login");
      assert.equal(result.headers?.get("x-robots-tag"), "noindex", "X-Robots-Tag");
    });
    test("G16.2 anonymous GET /admin: 307 to /admin/login with X-Robots-Tag noindex", async () => {
      const result = await request("GET", "/admin");
      assert.equal(result.status, 307, "GET /admin");
      assert.equal(new URL(result.location, BASE_URL).pathname, "/admin/login", "Location");
      assert.equal(result.headers?.get("x-robots-tag"), "noindex", "X-Robots-Tag");
    });
  }
});