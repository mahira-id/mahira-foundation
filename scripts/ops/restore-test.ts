import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import pg from "pg";
import { isLocalClusterUri, maintenanceUri } from "../local-db";
import { NEXT_BIN, REPO_ROOT, isPortOpen, runCommand, startNextServer, type ChildEnv } from "../lib/processes";
import { APPLICATIONS_BUCKET } from "../../payload/storage";
import { REQUIRED_BUCKETS } from "./backup";
import { isEntryModule, readOpsEnv } from "./env";
/**
 * Restore test of a backup set (M4-03; DECISIONS §2.22 decision 7, §2.23
 * decision 9; RPO 7 days, RTO 1 working day). Restores `cms.dump` into a
 * scratch database `mahira_restore` on the LOCAL test cluster, never into a
 * Supabase project, and proves the result:
 *
 *   1. the backup folder: manifest, SHA-256 of both dumps and of every object; the buckets
 *      `media`, `publication-files` and `applications` (Join CVs) were copied, each with as
 *      many objects as it counted
 *   2. `pg_restore --clean --if-exists` into `mahira_restore` (the dump holds CREATE SCHEMA public;\n *      time = the restore part of the RTO)
 *   3. every public table has the manifest's row count; every `application_cvs` record has
 *      its file in the `applications` copy (counts only, never a key)
 *   4. `app-auth.dump` lists the data of auth.users and auth.identities
 *      (its restore target is a Supabase project, which owns the auth schema)
 *   5. `next build` + `next start` on port 3300 against the restored database:
 *      `/`, `/id/publications`, `/id/about`, `/id/learning-hub` answer 200 and
 *      the publication index shows the title of one published public record
 *   6. the scratch database is dropped (unless --keep) and the server stopped
 *
 *   bun run ops:restore-test --from <backup folder> [--evidence <file>] [--skip-build] [--keep]
 *
 * Needs the local server (`bun run db:local start`) and `.env.prod-ops` only
 * for the project URL (no network call to Supabase). The evidence file holds
 * counts, statuses and durations, never data (it may live in a git-ignored folder). Nothing connects to a Supabase
 * database.
 */
const RESTORE_DB = "mahira_restore";
const PORT = Number(process.env.RESTORE_PORT ?? "3300");
const DEFAULT_PG_BIN = "C:\\Users\\BinaryVerse\\scoop\\apps\\postgresql\\current\\bin";
const pgBin = (name: string) => path.join(process.env.LOCAL_PG_BIN ?? DEFAULT_PG_BIN, `${name}.exe`);
type Manifest = {
  createdAtUtc: string;
  pgDump: string;
  cms: { file: string; bytes: number; sha256: string; tables: Record<string, number> };
  app: { file: string; bytes: number; sha256: string; counts: Record<string, number> };
  buckets: Record<string, number | null>;
  objects: Array<{ bucket: string; key: string; size: number; sha256: string; file: string }>;
};
function sha256(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
type BackupObjects = Pick<Manifest, "buckets" | "objects">;
/**
 * The object copies of a backup set: every REQUIRED_BUCKETS bucket was
 * copied (the bucket `applications` holds the Join CVs, Owner answer 5,
 * DECISIONS §2.27), each bucket lists as many objects as it counted, and
 * every object file has its manifest SHA-256. Failures name a bucket and a
 * position, never a key (CV keys carry applicant file names).
 */
export function verifyBackupObjects(set: BackupObjects, from: string): { failures: string[]; verified: Record<string, number> } {
  const failures: string[] = [];
  const verified: Record<string, number> = {};
  for (const bucket of REQUIRED_BUCKETS) {
    if (typeof set.buckets[bucket] !== "number") failures.push(`bucket ${bucket} is not copied in this backup set`);
  }
  set.objects.forEach((object, index) => {
    const file = path.join(from, object.file);
    if (existsSync(file) && sha256(file) === object.sha256) verified[object.bucket] = (verified[object.bucket] ?? 0) + 1;
    else failures.push(`object ${object.bucket}#${index + 1} missing or SHA-256 differs`);
  });
  for (const [bucket, count] of Object.entries(set.buckets)) {
    const listed = set.objects.filter((object) => object.bucket === bucket).length;
    if (count !== null && listed !== count) failures.push(`bucket ${bucket}: the manifest lists ${listed} objects instead of ${count}`);
  }
  return { failures, verified };
}
/** Pure: the storage key of a CV record (the S3 adapter's `prefix/filename`). */
export function cvObjectKey(prefix: string | null, filename: string): string {
  return path.posix.join(prefix ?? "", filename);
}
/** Pure: how many CV keys have no object in the backup's `applications` copy. */
export function cvRecordsWithoutObject(set: BackupObjects, cvKeys: string[]): number {
  const copied = new Set(set.objects.filter((object) => object.bucket === APPLICATIONS_BUCKET).map((object) => object.key));
  return cvKeys.filter((key) => !copied.has(key)).length;
}
function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}
export function parseRestoreArgs(argv: string[]): { from: string; evidence: string | null; skipBuild: boolean; keep: boolean } {
  let from = "";
  let evidence: string | null = null;
  let skipBuild = false;
  let keep = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--from") from = argv[++i] ?? "";
    else if (arg === "--evidence") evidence = argv[++i] ?? "";
    else if (arg === "--skip-build") skipBuild = true;
    else if (arg === "--keep") keep = true;
    else throw new Error(`Unknown option ${arg}`);
  }
  if (from === "") throw new Error("--from <backup folder> is required");
  if (evidence === "") throw new Error("--evidence needs a file");
  return { from, evidence, skipBuild, keep };
}
const seconds = (ms: number) => Math.round(ms / 100) / 10;
async function main(): Promise<number> {
  const args = parseRestoreArgs(process.argv.slice(2));
  const from = path.resolve(args.from);
  const manifestFile = path.join(from, "manifest.json");
  if (!existsSync(manifestFile)) throw new Error(`no manifest.json in ${from}`);
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as Manifest;
  const localEnv = parseEnv(readFileSync(path.join(REPO_ROOT, ".env.local-db"), "utf8"));
  const localUri = localEnv.LOCAL_DB_URI ?? "";
  if (!isLocalClusterUri(localUri)) throw new Error("LOCAL_DB_URI in .env.local-db is not the local test cluster.");
  if (!(await isPortOpen(54329))) throw new Error('the local server is not running; run "bun run db:local start".');
  const ops = readOpsEnv();
  const restoreUrl = new URL(localUri);
  restoreUrl.pathname = `/${RESTORE_DB}`;
  const restoreUri = restoreUrl.toString();
  const lines: string[] = [];
  const log = (line: string) => {
    lines.push(line);
    console.log(`[restore-test] ${line}`);
  };
  const failures: string[] = [];
  const timings: Record<string, number> = {};

  // 1. the backup folder
  let t0 = Date.now();
  if (sha256(path.join(from, manifest.cms.file)) !== manifest.cms.sha256) failures.push("cms.dump SHA-256 differs from the manifest");
  if (sha256(path.join(from, manifest.app.file)) !== manifest.app.sha256) failures.push("app-auth.dump SHA-256 differs from the manifest");
  const objectCheck = verifyBackupObjects(manifest, from);
  failures.push(...objectCheck.failures);
  const objectsOk = Object.values(objectCheck.verified).reduce((sum, n) => sum + n, 0);
  timings.verifyFiles = Date.now() - t0;
  log(`backup folder: dumps match the manifest; objects verified ${objectsOk}/${manifest.objects.length} (SHA-256), ${seconds(timings.verifyFiles)} s`);
  log(`buckets: ${Object.entries(manifest.buckets).map(([bucket, n]) => `${bucket}=${n === null ? "not found" : `${objectCheck.verified[bucket] ?? 0}/${n}`}`).join(" ")}`);

  // 2. restore
  const admin = new pg.Client({ connectionString: maintenanceUri(localUri) });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${RESTORE_DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${RESTORE_DB}`);
  } finally {
    await admin.end();
  }
  const local = new URL(localUri);
  const pgEnv: ChildEnv = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PGPASSWORD: decodeURIComponent(local.password) };
  t0 = Date.now();
  const restore = await runCommand(
    pgBin("pg_restore"),
    ["--clean", "--if-exists", "--no-owner", "--no-privileges", "-h", "127.0.0.1", "-p", local.port, "-U", decodeURIComponent(local.username), "-d", RESTORE_DB, path.join(from, manifest.cms.file)],
    { env: pgEnv, echo: false },
  );
  timings.restore = Date.now() - t0;
  if (restore.code !== 0) failures.push(`pg_restore exit ${restore.code}: ${restore.output.split(/\r?\n/).filter(Boolean).slice(-3).join(" | ")}`);
  log(`pg_restore exit=${restore.code}, ${seconds(timings.restore)} s`);

  // 3. row counts
  const client = new pg.Client({ connectionString: restoreUri });
  await client.connect();
  let titleToFind: { title: string; locale: string } | null = null;
  try {
    const tables = (
      await client.query(
        `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1`,
      )
    ).rows.map((row) => String(row.name));
    const mismatches: string[] = [];
    let rows = 0;
    for (const name of Object.keys(manifest.cms.tables)) {
      if (!tables.includes(name)) {
        mismatches.push(`${name}: table missing`);
        continue;
      }
      const n = Number((await client.query(`SELECT count(*)::int AS n FROM public.${pg.escapeIdentifier(name)}`)).rows[0]?.n);
      rows += n;
      if (n !== manifest.cms.tables[name]) mismatches.push(`${name}: ${n} instead of ${manifest.cms.tables[name]}`);
    }
    const extra = tables.filter((name) => !(name in manifest.cms.tables));
    if (extra.length > 0) mismatches.push(`tables not in the manifest: ${extra.join(", ")}`);
    const rls = (
      await client.query(
        `SELECT count(*) FILTER (WHERE NOT c.relrowsecurity)::int AS without FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'`,
      )
    ).rows[0]?.without;
    if (mismatches.length > 0) failures.push(`row counts differ: ${mismatches.join("; ")}`);
    if (Number(rls) !== 0) failures.push(`${rls} restored tables without RLS`);
    log(`row counts: ${Object.keys(manifest.cms.tables).length - mismatches.length}/${Object.keys(manifest.cms.tables).length} tables equal the manifest (${rows} rows); tables without RLS: ${rls}`);
    const keyTables = ["publications", "topics", "publication_types", "authors", "media", "publication_files", "toolkit_files", "lh_resources", "users", "about", "learning_hub", "applications", "application_cvs"];
    log(`key tables: ${keyTables.map((name) => `${name}=${manifest.cms.tables[name] ?? "-"}`).join(" ")}`);
    // Join CVs (M8-03): every restored CV record has its file in the backup's `applications` copy.
    if (tables.includes("application_cvs")) {
      const cvRows = (await client.query(`SELECT prefix, filename FROM public.application_cvs WHERE filename IS NOT NULL`)).rows;
      const cvKeys = cvRows.map((row) => cvObjectKey(row.prefix as string | null, String(row.filename)));
      const missing = cvRecordsWithoutObject(manifest, cvKeys);
      if (missing > 0) failures.push(`${missing} of ${cvKeys.length} CV records have no file in the applications copy`);
      log(`CV records with their file in the applications copy: ${cvKeys.length - missing}/${cvKeys.length}`);
    } else {
      log("CV records: no application_cvs table in this backup (taken before the Join migration)");
    }
    const pick = await client.query(
      `SELECT title, locale FROM publications WHERE _status = 'published' AND access_level = 'public' AND title IS NOT NULL ORDER BY (locale = 'id') DESC, published_at DESC NULLS LAST, id DESC LIMIT 1`,
    );
    if (pick.rows[0]) titleToFind = { title: String(pick.rows[0].title), locale: String(pick.rows[0].locale) };
  } finally {
    await client.end();
  }

  // 4. auth dump table of contents
  const toc = await runCommand(pgBin("pg_restore"), ["--list", path.join(from, manifest.app.file)], { echo: false });
  const tocText = toc.output;
  const hasUsers = /TABLE DATA auth users/.test(tocText);
  const hasIdentities = /TABLE DATA auth identities/.test(tocText);
  if (!hasUsers || !hasIdentities) failures.push("app-auth.dump does not list the data of auth.users and auth.identities");
  log(`app-auth.dump lists auth.users data: ${hasUsers}, auth.identities data: ${hasIdentities}; manifest counts ${Object.entries(manifest.app.counts).map(([name, n]) => `${name}=${n}`).join(" ")}`);

  // 5. pages against the restored database
  const env: ChildEnv = {
    ...process.env,
    PAYLOAD_SECRET: randomBytes(32).toString("base64url"),
    CMS_SUPABASE_DATABASE_URI: restoreUri,
    APP_SUPABASE_URL: ops.OPS_APP_SUPABASE_URL,
    APP_SUPABASE_S3_ACCESS_KEY_ID: ops.OPS_S3_ACCESS_KEY_ID,
    APP_SUPABASE_S3_SECRET_ACCESS_KEY: ops.OPS_S3_SECRET_ACCESS_KEY,
    // Defined but empty: Next never fills it from .env.local, so the account routes stay off.
    APP_SUPABASE_PUBLISHABLE_KEY: "",
    APP_SUPABASE_SECRET_KEY: "",
    VERCEL_ENV: undefined,
  };
  delete env.VERCEL_ENV;
  if (!args.skipBuild) {
    t0 = Date.now();
    const build = await runCommand(process.execPath, [NEXT_BIN, "build"], { env, echo: false });
    timings.build = Date.now() - t0;
    log(`next build against the restored database: exit=${build.code}, ${seconds(timings.build)} s`);
    if (build.code !== 0) failures.push("next build failed");
  }
  if (failures.length === 0 || args.skipBuild) {
    t0 = Date.now();
    const server = await startNextServer({ env, port: PORT, label: "restore" });
    try {
      timings.serverStart = Date.now() - t0;
      const statuses: Record<string, number> = {};
      let indexHtml = "";
      for (const route of ["/", "/id/publications", "/id/about", "/id/learning-hub"]) {
        const response = await fetch(`http://localhost:${PORT}${route}`, { redirect: "manual" });
        const body = await response.text();
        statuses[route] = response.status;
        if (route === "/id/publications") indexHtml = body;
        if (response.status !== 200) failures.push(`GET ${route} answered ${response.status}`);
      }
      log(`pages: ${Object.entries(statuses).map(([route, status]) => `${route}=${status}`).join(" ")}; server start ${seconds(timings.serverStart)} s`);
      if (titleToFind) {
        const indexUrl = `http://localhost:${PORT}/${titleToFind.locale === "en" ? "en" : "id"}/publications`;
        const html = titleToFind.locale === "en" ? await (await fetch(indexUrl)).text() : indexHtml;
        const shown = html.includes(escapeHtml(titleToFind.title));
        if (!shown) failures.push("the publication index does not show the title of a published public record");
        log(`publication index shows the title of one published public record (${titleToFind.locale}): ${shown}`);
      } else {
        failures.push("no published public publication to look for on the index");
      }
    } finally {
      await server.stop();
    }
  }

  // 6. clean up
  if (!args.keep) {
    const cleanup = new pg.Client({ connectionString: maintenanceUri(localUri) });
    await cleanup.connect();
    try {
      await cleanup.query(`DROP DATABASE IF EXISTS ${RESTORE_DB} WITH (FORCE)`);
    } finally {
      await cleanup.end();
    }
    log(`scratch database ${RESTORE_DB} dropped`);
  }
  const total = (timings.verifyFiles ?? 0) + (timings.restore ?? 0);
  log(`duration: restore ${seconds(timings.restore ?? 0)} s; build ${seconds(timings.build ?? 0)} s; checks and restore without build ${seconds(total)} s`);
  log(failures.length === 0 ? "PASS" : `FAIL (${failures.join("; ")})`);
  if (args.evidence) {
    writeFileSync(
      path.resolve(args.evidence),
      `# Restore test\n\nBackup set created ${manifest.createdAtUtc} (${manifest.pgDump}).\n\n${lines.map((line) => `- ${line}`).join("\n")}\n`,
    );
  }
  return failures.length === 0 ? 0 : 1;
}
if (isEntryModule(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(`[restore-test] error: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    },
  );
}
