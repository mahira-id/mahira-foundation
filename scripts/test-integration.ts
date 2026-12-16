import { randomBytes } from "node:crypto";
import { loadEnv } from "payload/node";

import { assertSafeTestTarget } from "../tests/helpers/target-guard";
import { NEXT_BIN, isPortOpen, runCommand, startNextServer, type ChildEnv } from "./lib/processes";

/**
 * DB integration tests (M3-10, Owner 2026-11-11, P2 A; since M4 PR-2 against
 * the LOCAL test database only, `bun run db:local`, DECISIONS §2.23 decision 7;
 * the target guard refuses a Supabase URI): build with the full env, `next start` on TEST_PORT
 * (3100), the test files one at a time in a fixed order (one node:test
 * process each), stop the server. Exit 0 only when every file passed.
 *
 *   access        role access, closed anonymous REST, anonymous Local API, lifecycle
 *   guards        Translation Group delete, publishedAt refill, last-Admin guard
 *   locale        locale routes, <html lang>, 404/308, no public locale fallback
 *   race          DEC-004 shared fields under concurrent writers (rerun on every Payload upgrade)
 *   workflow      draft/publish/revise/unpublish, public page freshness, liveOnSite, P5 guard
 *   homepage      / from CMS data: lead, latest (dated before undated), active topics, freshness (M3-04);
 *                 HP8/HP9: page-first and admin-first Payload init (second server on TEST_PORT + 1)
 *   admin         admin login redirect in proxy.ts, staff session on /admin (item 1c)
 *   index         /{locale}/publications: order, filters, pagination, URL state, noindex (M3-05)
 *   search        /{locale}/publications?q=: relevance, stemming, locale, AND filters, non-disclosure (M3-06)
 *   detail        /{locale}/publications/{slug}: public only, not-found + noindex, switcher, read failure
 *                 (DT10: second server on TEST_PORT + 1 with an unreachable database) (M3-05)
 *   preview       staff draft preview: /api/preview staff check + Draft Mode, detail in preview,
 *                 index and / never show drafts, /api/preview/exit (M3-05)
 *   redirect      308 of old publication slugs from the slug history, chains, reuse, ineligible
 *                 targets, delete, closed REST (M3-07)
 *   seo           canonical, hreflang, noindex, Open Graph/Twitter, sitemap, robots, generated
 *                 OG images, non-disclosure of ineligible records (M3-07)
 *   downloads     publication files: PDF content check, private bucket, /api/files/{id}/download
 *                 access checks and 60 s signed URL, decision 8, one record per file, client
 *                 uploads, /api/media/file/* 404 (M3-08)
 *   about         /{locale}/about from the `about` global: published only, EN checkbox, closed
 *                 REST, staff preview (?about=), SEO, sitemap; snapshot + restore of the
 *                 singleton (M3-09)
 *   learning-hub  /{locale}/learning-hub[/{slug}] from `learning-resources` + the `learning-hub`
 *                 global: published + public types only (no toolkit before M3-13), EN checkbox,
 *                 YouTube ID at the save boundary, closed REST/GraphQL, guide preview
 *                 (?resource=), SEO, sitemap; snapshot + restore of the global (M3-11/12)
 *   toolkits      toolkit files: private bucket under toolkits/, publish needs a ready file, one
 *                 toolkit per file, /api/learning-hub/files/{id}/download?locale= checks and 60 s
 *                 attachment URL, live-file rule, closed REST/GraphQL, client uploads (M3-13)
 *   events        /{locale}/events[/{slug}] from `events`: published only, EN checkbox, upcoming before
 *                 past by the dates, "Segera Hadir" / "Coming Soon" cards, portrait 1080x1350 image frame, external registration link only while
 *                 upcoming, event timezone label, 4/2/1 grid, closed REST/GraphQL, sitemap,
 *                 footer link (M8-02)
 *   join          Join opportunities from `opportunities`: anonymous reads (published only, this
 *                 locale, no fallback, EN box), the anonymous read of the `join-settings` switch,
 *                 closed REST/GraphQL (M8-03; the page tests come with the pages)
 *   applications  the Join form endpoint POST /api/join/applications (Origin check, body limits,
 *                 honeypot, switch, server-side validation, opportunity re-check), Admin-only
 *                 `applications` / `application-cvs`, CVs in the private bucket `applications`
 *                 of mahira.id (fixture-test- objects, swept and counted at the end), the staff
 *                 60 s signed CV URL, one log line per request (M8-03); the ops:backup copy of the
 *                 bucket (fixture prefix only) and the restore-test checks of that copy (JA15)
 *   auth          public accounts against the APP project's Supabase Auth: Origin check of the
 *                 form handlers, login, logout, session refresh and bad cookies on
 *                 /{locale}/account, email link, reset and change of password, input checks;
 *                 fixture users through the Admin API, no email sent (M5-01/M5-02)
 *   auth-boundary public and staff identity apart: no Payload access for a public account or
 *                 forged role metadata, a staff session is no public session, both side by
 *                 side, public PDF download unchanged (M5-01, SPIKE-002)
 *   account-pages the account pages (login, register, forgot-password, reset-password, account):
 *                 forms and their actions, noindex, status messages, the session on the
 *                 account page, staff cookie ignored, header link (M5-02)
 *   registered    registered files and visibility: SRS §12.1 Visitor/Registered/Editor/Admin
 *                 on /api/files/{id}/download (303 login, 307 only with a verified public
 *                 session, staff = anonymous, subscriber 404), bad and refreshed cookies, the
 *                 login return path, same HTML for every visitor, registered listed and
 *                 subscriber hidden everywhere, closed REST/GraphQL (M5-03/M5-04)
 *   keepalive     GET /api/keepalive: 401 without the cron secret, 200 with it (SELECT 1 on the
 *                 test DB, ListObjectsV2 MaxKeys 1 on publication-files), one log line (M4-04);
 *                 the server and this file get a random CRON_SECRET for the run
 *   cleanup       the pre-go-live cleanup script with --target local: dry run read-only with a
 *                 hash, wrong hash refused, execute keeps the Admin and both globals (M4 PR-2);
 *                 empties the local test DB, so run `bun run db:local prepare` before the next run
 *   db-invariants users = 1 + Owner Admin, RLS, migrations ran, 0 fixtures left, no fixture
 *                 text in the About and Learning Hub globals (always last)
 *
 * Usage: bun run test:integration [--skip-build] [--only access,guards,...,index,search,detail,preview,redirect,seo,downloads,about,learning-hub,toolkits,events,join,applications,auth,auth-boundary,account-pages,registered,keepalive,cleanup,db-invariants]
 * Never run two at once: the files share one database and one port.
 */
const FILES = {
  access: "tests/integration/access.test.ts",
  guards: "tests/integration/guards.test.ts",
  locale: "tests/integration/locale.test.ts",
  race: "tests/integration/race.test.ts",
  workflow: "tests/integration/workflow.test.ts",
  homepage: "tests/integration/homepage.test.ts",
  admin: "tests/integration/admin.test.ts",
  index: "tests/integration/publication-index.test.ts",
  search: "tests/integration/publication-search.test.ts",
  detail: "tests/integration/publication-detail.test.ts",
  preview: "tests/integration/preview.test.ts",
  redirect: "tests/integration/slug-redirect.test.ts",
  seo: "tests/integration/seo.test.ts",
  downloads: "tests/integration/publication-files.test.ts",
  about: "tests/integration/about.test.ts",
  "learning-hub": "tests/integration/learning-hub.test.ts",
  toolkits: "tests/integration/toolkit-files.test.ts",
  events: "tests/integration/events.test.ts",
  join: "tests/integration/join.test.ts",
  applications: "tests/integration/applications.test.ts",
  auth: "tests/integration/auth.test.ts",
  "auth-boundary": "tests/integration/auth-boundary.test.ts",
  "account-pages": "tests/integration/account-pages.test.ts",
  registered: "tests/integration/registered-files.test.ts",
  keepalive: "tests/integration/keepalive.test.ts",
  cleanup: "tests/integration/cleanup.test.ts",
  "db-invariants": "tests/integration/db-invariants.test.ts",
} as const;
type Name = keyof typeof FILES;
const ORDER = Object.keys(FILES) as Name[];
const PORT = Number(process.env.TEST_PORT ?? "3100");

function parseArgs(argv: string[]): { skipBuild: boolean; names: Name[] } {
  const skipBuild = argv.includes("--skip-build");
  const index = argv.indexOf("--only");
  let names = ORDER;
  if (index !== -1) {
    const list = (argv[index + 1] ?? "").split(",").map((name) => name.trim()).filter(Boolean);
    if (list.length === 0) throw new Error(`--only needs a list of: ${ORDER.join(", ")}`);
    for (const name of list) {
      if (!(ORDER as string[]).includes(name)) throw new Error(`Unknown test file "${name}"; allowed: ${ORDER.join(", ")}`);
    }
    // Keep the documented order whatever the argument order is.
    names = ORDER.filter((name) => list.includes(name));
  }
  for (const arg of argv) {
    if (arg.startsWith("--") && arg !== "--skip-build" && arg !== "--only") throw new Error(`Unknown option ${arg}`);
  }
  return { skipBuild, names };
}

async function main(): Promise<number> {
  const { skipBuild, names } = parseArgs(process.argv.slice(2));
  const major = Number(process.version.slice(1).split(".")[0]);
  console.log(`[integration] node ${process.version}; files: ${names.join(", ")}; build: ${skipBuild ? "skipped" : "yes"}; port ${PORT}`);
  if (major !== 26) throw new Error(`Node ${process.version}: the integration tests run on Node 26.x only (DEC-018).`);

  loadEnv();
  assertSafeTestTarget();
  if (Number.isNaN(PORT)) throw new Error("TEST_PORT is not a number.");
  if (await isPortOpen(PORT)) throw new Error(`Port ${PORT} is already in use; stop that server first.`);

  // M4-04: a random cron secret for this run only (area keepalive); never printed.
  const env: ChildEnv = { ...process.env, CRON_SECRET: randomBytes(32).toString("base64url") };
  if (!skipBuild) {
    console.log("[integration] next build (full CMS env)");
    const build = await runCommand(process.execPath, [NEXT_BIN, "build"], { env });
    console.log(`[integration] build exit=${build.code}`);
    if (build.code !== 0) return 1;
  }

  // No REST warm-up: GET / is the first request, so the REST tests also run
  // against a page-first Payload instance (TEST-PLAN §12.5, HP8/HP9).
  const server = await startNextServer({ env, port: PORT, label: "integration" });
  const results: Array<[Name, number]> = [];
  try {
    console.log(`[integration] server started on ${PORT} (log: ${server.logFile})`);
    // One `node --test` process per file: node:test sorts the files of one
    // invocation by name, and db-invariants must run last. Every file runs,
    // even after a failure, so db-invariants always checks the final state.
    for (const name of names) {
      console.log(`\n[integration] ${name}: ${FILES[name]}`);
      // TEST_SERVER_LOG: the server's log file, so the download tests can read
      // the FR-026 log lines back (tests/helpers/http.ts). Set by this runner only.
      const result = await runCommand(
        process.execPath,
        ["--import", "tsx", "--test", "--test-concurrency=1", "--test-timeout=300000", "--test-reporter=spec", FILES[name]],
        { env: { ...env, TEST_BASE_URL: `http://localhost:${PORT}`, TEST_SERVER_LOG: server.logFile } },
      );
      results.push([name, result.code]);
      console.log(`[integration] ${name} exit=${result.code}`);
    }
  } finally {
    const keepLog = results.length < names.length || results.some(([, code]) => code !== 0);
    await server.stop({ keepLog });
    console.log(
      `[integration] server stopped; log ${keepLog ? `kept for debugging: ${server.logFile} (delete it after reading)` : "deleted"}`,
    );
  }
  const failed = results.filter(([, code]) => code !== 0);
  console.log(`[integration] summary: ${results.map(([name, code]) => `${name}=${code}`).join(" ")}`);
  console.log(`[integration] ${failed.length === 0 ? "PASS" : `FAIL (${failed.map(([name]) => name).join(", ")})`}`);
  return failed.length === 0 ? 0 : 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`[integration] error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  },
);
