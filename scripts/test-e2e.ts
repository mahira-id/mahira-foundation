import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadEnv } from "payload/node";

import { assertNoE2eLeftovers, cleanupE2eFixtures, createE2eFixtures, e2eEnvNames } from "../tests/helpers/e2e-fixtures";
import { assertOwnerIntact, readApplicationsOpen, setApplicationsOpen } from "../tests/helpers/fixtures";
import { closeTestPayload, getTestPayload } from "../tests/helpers/payload";
import { assertSafeAuthTarget } from "../tests/helpers/supabase-admin";
import { assertSafeTestTarget } from "../tests/helpers/target-guard";
import { NEXT_BIN, isPortOpen, runCommand, startNextServer, type ChildEnv } from "./lib/processes";

/**
 * E2E tests with Playwright (M4-01, DECISIONS §2.22 decision 13). Chromium
 * only, run under Node (DEC-018), never in CI.
 *
 * Local mode (default): build with the full env (unless `--skip-build`),
 * create the `fixture-test-e2e-` data in the local test database (`bun run
 * db:local`; the target guard refuses a Supabase URI, DECISIONS §2.23
 * decision 7) and the APP project's Auth (the same guards as the
 * integration tests; never the Owner's account), `next start` on port 3200 (E2E_PORT), run the specs on
 * the `desktop` and `mobile` projects, then clean up and stop the server.
 * The facts go to a JSON file in a temp folder, the two fixture passwords
 * only into the environment of the Playwright process. No `storageState`.
 *
 *   bun run test:e2e [--skip-build] [--project desktop|mobile] [--grep <pattern>]
 *
 * Smoke mode: no server, no fixtures, no database; only the anonymous
 * `@smoke` specs against a given URL (e.g. Production after a deploy):
 *
 *   bun run test:e2e --smoke --base-url https://mahira.id [--production]
 *
 * `--production` makes the robots check expect the Production form
 * (`Allow: /`, `Disallow: /api/files/`, Sitemap line). Without it the
 * non-Production form (`Disallow: /`) is expected, as on a local server and
 * on Preview. Never run two at once: the specs share one database and port.
 */
const PORT = Number(process.env.E2E_PORT ?? "3200");
const PLAYWRIGHT_CLI = path.join("node_modules", "@playwright", "test", "cli.js");
/** Title tag of the specs that need the Join form switch off (M8-03); they run in a second Playwright pass. */
const JOIN_CLOSED_TAG = "@join-closed";

type Args = { smoke: boolean; baseUrl: string | null; production: boolean; skipBuild: boolean; project: string | null; grep: string | null };

function parseArgs(argv: string[]): Args {
  const args: Args = { smoke: false, baseUrl: null, production: false, skipBuild: false, project: null, grep: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (!next || next.startsWith("--")) throw new Error(`${arg} needs a value`);
      return next;
    };
    if (arg === "--smoke") args.smoke = true;
    else if (arg === "--production") args.production = true;
    else if (arg === "--skip-build") args.skipBuild = true;
    else if (arg === "--base-url") args.baseUrl = value();
    else if (arg === "--project") args.project = value();
    else if (arg === "--grep") args.grep = value();
    else throw new Error(`Unknown option ${arg}`);
  }
  if (args.project !== null && args.project !== "desktop" && args.project !== "mobile") throw new Error("--project must be desktop or mobile");
  if (args.smoke) {
    if (!args.baseUrl) throw new Error("--smoke needs --base-url <url>");
    let url: URL;
    try {
      url = new URL(args.baseUrl);
    } catch {
      throw new Error("--base-url is not a URL");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("--base-url must be http(s)");
    args.baseUrl = url.origin;
  } else if (args.baseUrl || args.production) {
    throw new Error("--base-url and --production belong to --smoke");
  }
  return args;
}

function playwrightArgs(args: Args, extra: string[] = []): string[] {
  const list = [PLAYWRIGHT_CLI, "test"];
  if (args.project) list.push("--project", args.project);
  if (args.smoke) list.push("--grep", "@smoke");
  else if (args.grep) list.push("--grep", args.grep);
  return [...list, ...extra];
}

async function smoke(args: Args): Promise<number> {
  console.log(`[e2e] smoke mode against ${args.baseUrl}; production robots expected: ${args.production}`);
  const env: ChildEnv = {
    ...process.env,
    E2E_BASE_URL: args.baseUrl ?? "",
    E2E_SMOKE: "1",
    E2E_EXPECT_PRODUCTION: args.production ? "1" : "0",
  };
  const result = await runCommand(process.execPath, playwrightArgs(args), { env });
  console.log(`[e2e] playwright exit=${result.code}`);
  return result.code === 0 ? 0 : 1;
}

async function local(args: Args): Promise<number> {
  loadEnv();
  assertSafeTestTarget();
  assertSafeAuthTarget();
  if (Number.isNaN(PORT)) throw new Error("E2E_PORT is not a number.");
  if (await isPortOpen(PORT)) throw new Error(`Port ${PORT} is already in use; stop that server first.`);

  const env: ChildEnv = { ...process.env };
  if (!args.skipBuild) {
    console.log("[e2e] next build (full CMS env)");
    const build = await runCommand(process.execPath, [NEXT_BIN, "build"], { env, echo: false });
    console.log(`[e2e] build exit=${build.code}`);
    if (build.code !== 0) {
      console.log(build.output.split("\n").slice(-40).join("\n"));
      return 1;
    }
  }

  const names = e2eEnvNames();
  const tempDir = mkdtempSync(path.join(tmpdir(), "mahira-e2e-"));
  const factsFile = path.join(tempDir, "facts.json");
  let payload: Awaited<ReturnType<typeof getTestPayload>> | undefined;
  let server: Awaited<ReturnType<typeof startNextServer>> | undefined;
  let code = 1;
  let originalJoinOpen: boolean | undefined;
  try {
    payload = await getTestPayload();
    console.log(`[e2e] cleanup at start removed ${await cleanupE2eFixtures(payload)}`);
    await assertOwnerIntact(payload);
    // The Join form switch (M8-03): the fixtures turn it on; it is put back in `finally`.
    originalJoinOpen = await readApplicationsOpen(payload);
    const { facts, secrets } = await createE2eFixtures(payload);
    writeFileSync(factsFile, JSON.stringify(facts), "utf8");
    console.log("[e2e] fixtures created");

    server = await startNextServer({ env, port: PORT, label: "e2e" });
    console.log(`[e2e] server started on ${PORT} (log: ${server.logFile})`);
    const runEnv: ChildEnv = {
      ...env,
      E2E_BASE_URL: `http://localhost:${PORT}`,
      [names.facts]: factsFile,
      [names.editor]: secrets.editorPassword,
      [names.user]: secrets.userPassword,
    };
    // Phase 1: the form switch is on; the specs tagged @join-closed need it off and run in phase 2.
    const result = await runCommand(process.execPath, playwrightArgs(args, ["--grep-invert", JOIN_CLOSED_TAG]), { env: runEnv });
    console.log(`[e2e] playwright exit=${result.code}`);
    code = result.code === 0 ? 0 : 1;
    // Phase 2: the switch is off (the default, and the Production state until the Owner opens it, M8-04).
    if (!args.grep || args.grep.includes("join") || args.grep.includes(JOIN_CLOSED_TAG)) {
      await setApplicationsOpen(payload, false);
      const closed = await runCommand(process.execPath, [PLAYWRIGHT_CLI, "test", ...(args.project ? ["--project", args.project] : []), "--grep", JOIN_CLOSED_TAG], { env: runEnv });
      console.log(`[e2e] playwright (switch off) exit=${closed.code}`);
      if (closed.code !== 0) code = 1;
    }
  } finally {
    const failed = code !== 0;
    if (server) {
      await server.stop({ keepLog: failed });
      console.log(`[e2e] server stopped; log ${failed ? `kept for debugging: ${server.logFile} (delete it after reading)` : "deleted"}`);
    }
    if (payload) {
      try {
        if (originalJoinOpen !== undefined) await setApplicationsOpen(payload, originalJoinOpen);
        console.log(`[e2e] cleanup at end removed ${await cleanupE2eFixtures(payload)}`);
        await assertOwnerIntact(payload);
        await assertNoE2eLeftovers(payload);
        console.log("[e2e] 0 fixtures left; Owner guard ok");
      } catch (error) {
        console.error(`[e2e] cleanup problem: ${error instanceof Error ? error.message : String(error)}`);
        code = 1;
      }
      await closeTestPayload(payload);
    }
    rmSync(tempDir, { recursive: true, force: true });
  }
  return code;
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const major = Number(process.version.slice(1).split(".")[0]);
  if (major !== 26) throw new Error(`Node ${process.version}: the E2E tests run on Node 26.x only (DEC-018).`);
  console.log(`[e2e] node ${process.version}; mode: ${args.smoke ? "smoke" : "local"}`);
  return args.smoke ? smoke(args) : local(args);
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`[e2e] error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  },
);
