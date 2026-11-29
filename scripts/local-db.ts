import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";
import { sql } from "@payloadcms/db-postgres";
import pg from "pg";
import { loadEnv } from "payload/node";
import { isLoopbackDatabase } from "../payload/db/ssl";
import { assertSafeTestTarget, namesSupabase } from "../tests/helpers/target-guard";
import { closeTestPayload, getTestPayload } from "../tests/helpers/payload";
import { REPO_ROOT, isPortOpen, runCommand } from "./lib/processes";
import { isEntryModule } from "./ops/env";
/**
 * Local PostgreSQL test server (M4 PR-2, DECISIONS §2.23 decisions 7, 8;
 * Owner answer 12, DECISIONS §2.24). The CMS database integration areas and
 * the E2E local mode run against this server, never against `mahira-cms`
 * (both Supabase projects are production). Nothing is installed: the scoop
 * PostgreSQL binaries (18.6) are used, and the server runs only while the
 * Owner or a script needs it.
 *
 *   bun run db:local init      create the cluster (once) and write .env.local-db
 *   bun run db:local start     start the server (127.0.0.1:54329 only)
 *   bun run db:local stop      stop it
 *   bun run db:local status    server state
 *   bun run db:local check     the test target guard on the current environment
 *   bun run db:local prepare   drop + create `mahira_test`, run every migration,
 *                              create one Admin and one Author, Topic and Type
 *                              (the tests reuse existing ones, tests/helpers/fixtures.ts firstId)
 *
 * Files (both git-ignored, outside git history): the cluster lives in
 * `%LOCALAPPDATA%\mahira\pg-test`; `.env.local-db` in the repository root
 * holds LOCAL_DB_URI (a random superuser password, loopback only). Next
 * does not read `.env.local-db`. `prepare` only ever touches the database
 * named `mahira_test` of this one cluster, and refuses any other URI.
 * The fixture Admin has the email `local-admin@example.invalid` and a random
 * password that is never stored or printed.
 */
export const LOCAL_PORT = 54329;
export const LOCAL_DB_NAME = "mahira_test";
export const LOCAL_ENV_FILE = ".env.local-db";
const DEFAULT_PG_BIN = "C:\\Users\\BinaryVerse\\scoop\\apps\\postgresql\\current\\bin";
const PG_BIN = process.env.LOCAL_PG_BIN ?? DEFAULT_PG_BIN;
const DATA_DIR = path.join(process.env.LOCALAPPDATA ?? path.join(homedir(), "AppData", "Local"), "mahira", "pg-test");
const LOG_FILE = path.join(DATA_DIR, "server.log");
const exe = (name: string) => path.join(PG_BIN, `${name}.exe`);
const PREFIX = "db:local refused:";

/** Pure: the URI `prepare` may touch: this cluster's loopback port and database name only. */
export function isLocalClusterUri(uri: string, port: number = LOCAL_PORT): boolean {
  if (namesSupabase(uri) || !isLoopbackDatabase(uri)) return false;
  try {
    const url = new URL(uri);
    return url.port === String(port) && url.pathname === `/${LOCAL_DB_NAME}`;
  } catch {
    return false;
  }
}
/** Pure: the same server and user, another database name (for the maintenance connection). */
export function maintenanceUri(uri: string): string {
  const url = new URL(uri);
  url.pathname = "/postgres";
  return url.toString();
}
function readLocalUri(): string {
  const file = path.join(REPO_ROOT, LOCAL_ENV_FILE);
  if (!existsSync(file)) throw new Error(`${PREFIX} ${LOCAL_ENV_FILE} not found; run "bun run db:local init" first.`);
  const uri = parseEnv(readFileSync(file, "utf8")).LOCAL_DB_URI ?? "";
  if (!isLocalClusterUri(uri)) {
    throw new Error(`${PREFIX} LOCAL_DB_URI in ${LOCAL_ENV_FILE} is not postgresql://…@127.0.0.1:${LOCAL_PORT}/${LOCAL_DB_NAME}.`);
  }
  return uri;
}
function requireBinaries(): void {
  for (const name of ["initdb", "pg_ctl"]) {
    if (!existsSync(exe(name))) throw new Error(`${PREFIX} ${exe(name)} not found (set LOCAL_PG_BIN to the PostgreSQL bin folder).`);
  }
}
async function init(): Promise<number> {
  requireBinaries();
  if (existsSync(path.join(DATA_DIR, "PG_VERSION"))) {
    console.log(`[db:local] cluster already exists at ${DATA_DIR}; nothing changed.`);
    return 0;
  }
  if (existsSync(path.join(REPO_ROOT, LOCAL_ENV_FILE))) {
    throw new Error(`${PREFIX} ${LOCAL_ENV_FILE} exists but the cluster does not; delete ${LOCAL_ENV_FILE} yourself and run init again.`);
  }
  mkdirSync(path.dirname(DATA_DIR), { recursive: true });
  const password = randomBytes(24).toString("base64url");
  const pwFile = path.join(path.dirname(DATA_DIR), `pw-${process.pid}.tmp`);
  writeFileSync(pwFile, `${password}\n`, { mode: 0o600 });
  try {
    const result = await runCommand(
      exe("initdb"),
      ["-D", DATA_DIR, "-U", "postgres", "-E", "UTF8", "--locale-provider=builtin", "--builtin-locale=C.UTF-8", "--locale=C", "--auth=scram-sha-256", `--pwfile=${pwFile}`],
      { echo: false },
    );
    if (result.code !== 0) {
      console.error(result.output.split(/\r?\n/).slice(-8).join("\n"));
      return 1;
    }
  } finally {
    rmSync(pwFile, { force: true });
  }
  appendFileSync(
    path.join(DATA_DIR, "postgresql.conf"),
    `\n# Mahira local test server (scripts/local-db.ts)\nlisten_addresses = '127.0.0.1'\nport = ${LOCAL_PORT}\nfsync = off\nsynchronous_commit = off\nfull_page_writes = off\nmax_connections = 40\n`,
  );
  writeFileSync(
    path.join(REPO_ROOT, LOCAL_ENV_FILE),
    `# Local test PostgreSQL (bun run db:local). Git ignores this file; Next does not read it.\nLOCAL_DB_URI=postgresql://postgres:${password}@127.0.0.1:${LOCAL_PORT}/${LOCAL_DB_NAME}\n`,
    { mode: 0o600 },
  );
  console.log(`[db:local] cluster created at ${DATA_DIR}; ${LOCAL_ENV_FILE} written (value not printed).`);
  console.log("[db:local] next: bun run db:local start; then set .env.local to the local values (ENVIRONMENTS §3.1 P-C); then bun run db:local prepare");
  return 0;
}
async function start(): Promise<number> {
  requireBinaries();
  if (!existsSync(path.join(DATA_DIR, "PG_VERSION"))) throw new Error(`${PREFIX} no cluster; run "bun run db:local init" first.`);
  if (await isPortOpen(LOCAL_PORT)) {
    console.log(`[db:local] something already listens on ${LOCAL_PORT}; not starting a second server.`);
    return 0;
  }
  // pg_ctl returns when the server accepts connections (-w); output goes to the log file.
  // No stdio pipes: the server would inherit them and a piped runCommand never sees "close".
  const result = spawnSync(exe("pg_ctl"), ["-D", DATA_DIR, "-l", LOG_FILE, "-w", "-t", "60", "start"], { stdio: "ignore", windowsHide: true });
  const up = await isPortOpen(LOCAL_PORT);
  console.log(`[db:local] start: pg_ctl exit=${result.status}; listening on 127.0.0.1:${LOCAL_PORT}: ${up}`);
  if (!up && existsSync(LOG_FILE)) console.error(readFileSync(LOG_FILE, "utf8").split(/\r?\n/).slice(-8).join("\n"));
  return up ? 0 : 1;
}
async function stop(): Promise<number> {
  requireBinaries();
  if (!existsSync(path.join(DATA_DIR, "PG_VERSION"))) return 0;
  const result = spawnSync(exe("pg_ctl"), ["-D", DATA_DIR, "-m", "fast", "-w", "-t", "60", "stop"], { stdio: "ignore", windowsHide: true });
  const up = await isPortOpen(LOCAL_PORT);
  console.log(`[db:local] stop: pg_ctl exit=${result.status}; still listening: ${up}`);
  return up ? 1 : 0;
}
async function status(): Promise<number> {
  console.log(`[db:local] cluster: ${existsSync(path.join(DATA_DIR, "PG_VERSION")) ? DATA_DIR : "not created"}; listening on 127.0.0.1:${LOCAL_PORT}: ${await isPortOpen(LOCAL_PORT)}`);
  return 0;
}
function check(): number {
  loadEnv();
  assertSafeTestTarget();
  console.log("[db:local] local target OK");
  return 0;
}
async function prepare(): Promise<number> {
  const uri = readLocalUri();
  if (!(await isPortOpen(LOCAL_PORT))) throw new Error(`${PREFIX} the local server is not running; run "bun run db:local start".`);
  // Drop and create only `mahira_test` on this cluster.
  const admin = new pg.Client({ connectionString: maintenanceUri(uri) });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${LOCAL_DB_NAME} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${LOCAL_DB_NAME}`);
  } finally {
    await admin.end();
  }
  console.log(`[db:local] database ${LOCAL_DB_NAME} recreated`);
  // The same CMS set the tests use; the database is the local one whatever .env.local says.
  loadEnv();
  process.env.CMS_SUPABASE_DATABASE_URI = uri;
  assertSafeTestTarget();
  const payload = await getTestPayload();
  try {
    await payload.db.migrate();
    const ts = await (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<{ rows: Array<Record<string, unknown>> }> } }).drizzle.execute(
      sql`SELECT cfgname FROM pg_ts_config WHERE cfgname IN ('indonesian', 'english') ORDER BY 1`,
    );
    const configs = ts.rows.map((row) => String(row.cfgname));
    console.log(`[db:local] migrations applied; text search configs: ${configs.join(", ")}`);
    if (!configs.includes("indonesian") || !configs.includes("english")) {
      throw new Error(`${PREFIX} the text search configs indonesian and english are not both present.`);
    }
    const users = await payload.find({ collection: "users", limit: 1, depth: 0, overrideAccess: true });
    if (users.totalDocs !== 0) throw new Error(`${PREFIX} the fresh database already has users.`);
    await payload.create({
      collection: "users",
      data: { email: "local-admin@example.invalid", password: randomBytes(24).toString("base64url"), role: "admin" },
      overrideAccess: true,
    });
    const author = await payload.create({
      collection: "authors",
      data: { displayName: "Local Seed Author", slug: "local-seed-author" },
      overrideAccess: true,
    });
    for (const collection of ["topics", "publication-types"] as const) {
      const seed = await payload.create({
        collection,
        data: { name: `Seed ${collection} id`, slug: `local-seed-${collection}`, isActive: false },
        locale: "id",
        overrideAccess: true,
      });
      await payload.update({ collection, id: seed.id, data: { name: `Seed ${collection} en`, isActive: true }, locale: "en", overrideAccess: true });
    }
    console.log(`[db:local] seeded: 1 Admin, authors=${author.id ? 1 : 0}, 1 topic, 1 publication type`);
  } finally {
    await closeTestPayload(payload);
  }
  return 0;
}
async function main(): Promise<number> {
  const command = process.argv[2];
  switch (command) {
    case "init":
      return init();
    case "start":
      return start();
    case "stop":
      return stop();
    case "status":
      return status();
    case "check":
      return check();
    case "prepare":
      return prepare();
    default:
      throw new Error(`Usage: bun run db:local init|start|stop|status|check|prepare`);
  }
}
if (isEntryModule(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(`[db:local] error: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    },
  );
}
