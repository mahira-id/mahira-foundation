import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import { GetObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import pg from "pg";
import { SUPABASE_ROOT_CA_2021 } from "../../payload/db/supabase-root-ca";
import type { CmsEnv } from "../../payload/env";
import { storageClientConfig } from "../../payload/storage";
import { REPO_ROOT, runCommand } from "../lib/processes";
import { isEntryModule, readOpsEnv, type OpsEnv } from "./env";
/**
 * Backup of both production projects (M4-03; DECISIONS §2.22 decision 7,
 * §2.23 decision 9; Owner answer 3, DECISIONS §2.24). RPO 7 days.
 *
 *   bun run ops:backup [--dest <folder>]
 *
 * Writes one backup set into a new folder outside the repository (default
 * `%USERPROFILE%\mahira-backups\<UTC time>`; a folder inside the repository
 * or a non-empty folder is refused, so a dump can never reach git):
 *   cms.dump            pg_dump of `mahira-cms`, schema `public`, custom format
 *   app-auth.dump       pg_dump of `mahira.id`, data of `auth.users` and `auth.identities` only
 *                       (emails and password hashes: personal data, keep the folder on an
 *                       encrypted disk; the Supabase Auth schema itself comes from Supabase)
 *   objects/<bucket>/…  every object of the buckets `media`, `publication-files`,
 *                       `applications` (Join CVs, M8-03; Owner answer 5, DECISIONS §2.27:
 *                       applicant personal data, same encrypted drive) and `spike-m2-public`
 *                       (while it still exists); a missing bucket other than `spike-m2-public` fails the run
 *   manifest.json       row counts per table, object list with size and SHA-256, dump sizes
 *
 * Credentials: `.env.prod-ops` (scripts/ops/env.ts). `pg_dump` 18 is taken from
 * LOCAL_PG_BIN or the scoop path; the database password goes into the child's
 * environment (PGPASSWORD), never onto a command line. TLS is verified against
 * the pinned Supabase Root 2021 CA. Every database session reads only. The
 * console shows counts and sizes, never a value or an email.
 */
const DEFAULT_PG_BIN = "C:\\Users\\BinaryVerse\\scoop\\apps\\postgresql\\current\\bin";
/** Buckets every backup set must hold; `ops:restore-test` checks them in the manifest. */
export const REQUIRED_BUCKETS = ["media", "publication-files", "applications"] as const;
export const BACKUP_BUCKETS = [...REQUIRED_BUCKETS, "spike-m2-public"] as const;
const PREFIX = "Backup refused:";

/** Pure: true when `target` is `parent` or inside it (case-insensitive on Windows). */
export function isInside(target: string, parent: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(target));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
/** Pure: throws when the folder is inside the repository. */
export function assertOutsideRepo(dest: string, repoRoot: string = REPO_ROOT): void {
  if (isInside(dest, repoRoot)) throw new Error(`${PREFIX} the destination is inside the repository; choose a folder outside it.`);
}
/** Pure: `20261129T114500Z` from a date. */
export function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}
export function defaultBackupDir(date: Date = new Date(), home: string = homedir()): string {
  return path.join(home, "mahira-backups", utcStamp(date));
}
/**
 * Pure: a relative file path for a bucket object key that is safe on Windows:
 * `/` makes sub-folders, characters Windows forbids (`<>:"|?*\` and control
 * characters) and a leading/trailing dot or space of a segment become
 * `%XX`, and `.`/`..` segments never survive. The manifest keeps the real key.
 */
export function objectFilePath(bucket: string, key: string): string {
  const encode = (text: string) =>
    text.replace(/[<>:"|?*\\%\u0000-\u001f]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
  const segments = key.split("/").map((segment) => {
    let safe = encode(segment);
    if (safe === "") safe = "%00";
    if (/^\.+$/.test(safe)) safe = safe.replace(/\./g, "%2E");
    safe = safe.replace(/^ /, "%20").replace(/[ .]$/, (char) => (char === " " ? "%20" : "%2E"));
    return safe;
  });
  return path.join("objects", encode(bucket), ...segments);
}
export function parseBackupArgs(argv: string[]): { dest: string | null } {
  let dest: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dest") {
      dest = argv[i + 1] ?? "";
      if (dest === "" || dest.startsWith("--")) throw new Error("--dest needs a folder");
      i++;
    } else {
      throw new Error(`Unknown option ${argv[i]}`);
    }
  }
  return { dest };
}
function pgBin(name: string): string {
  return path.join(process.env.LOCAL_PG_BIN ?? DEFAULT_PG_BIN, `${name}.exe`);
}
type Connection = { host: string; port: string; user: string; password: string; database: string };
function connectionOf(uri: string): Connection {
  const url = new URL(uri);
  return {
    host: url.hostname,
    port: url.port || "5432",
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, "")) || "postgres",
  };
}
function sha256OfFile(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
async function dump(connection: Connection, caFile: string, extraArgs: string[], file: string): Promise<{ bytes: number; sha256: string }> {
  const result = await runCommand(pgBin("pg_dump"), [...extraArgs, "--no-owner", "--no-privileges", `--file=${file}`], {
    echo: false,
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      PGHOST: connection.host,
      PGPORT: connection.port,
      PGUSER: connection.user,
      PGPASSWORD: connection.password,
      PGDATABASE: connection.database,
      PGSSLMODE: "verify-full",
      PGSSLROOTCERT: caFile,
    },
  });
  if (result.code !== 0) {
    const reason = result.output.split(/\r?\n/).filter((line) => line.trim() !== "").slice(-3).join(" | ");
    throw new Error(`pg_dump failed (exit ${result.code}): ${reason}`);
  }
  return { bytes: statSync(file).size, sha256: sha256OfFile(file) };
}
async function readOnlyClient(uri: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: uri, ssl: { ca: SUPABASE_ROOT_CA_2021 } });
  await client.connect();
  await client.query("SET default_transaction_read_only = on");
  return client;
}
/** Exact row counts of every ordinary table of schema `public`. */
async function cmsCounts(uri: string): Promise<Record<string, number>> {
  const client = await readOnlyClient(uri);
  try {
    const tables = await client.query(
      `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY 1`,
    );
    const counts: Record<string, number> = {};
    for (const row of tables.rows) {
      const name = String(row.name);
      const result = await client.query(`SELECT count(*)::int AS n FROM public.${pg.escapeIdentifier(name)}`);
      counts[name] = Number(result.rows[0]?.n);
    }
    return counts;
  } finally {
    await client.end();
  }
}
async function authCounts(uri: string): Promise<Record<string, number>> {
  const client = await readOnlyClient(uri);
  try {
    const counts: Record<string, number> = {};
    for (const table of ["users", "identities"]) {
      const result = await client.query(`SELECT count(*)::int AS n FROM auth.${table}`);
      counts[`auth.${table}`] = Number(result.rows[0]?.n);
    }
    return counts;
  } finally {
    await client.end();
  }
}
export type ObjectEntry = { bucket: string; key: string; size: number; sha256: string; file: string };
async function copyBucket(s3: S3Client, bucket: string, dest: string, prefix?: string): Promise<ObjectEntry[] | null> {
  const keys: Array<{ key: string; size: number }> = [];
  let token: string | undefined;
  try {
    do {
      const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
      for (const item of page.Contents ?? []) if (item.Key) keys.push({ key: item.Key, size: item.Size ?? 0 });
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
  } catch (error) {
    const name = (error as { name?: string; Code?: string }).name ?? "";
    if (name === "NoSuchBucket" || (error as { Code?: string }).Code === "NoSuchBucket") return null;
    throw new Error(`listing bucket ${bucket} failed: ${name || "Error"}`);
  }
  const entries: ObjectEntry[] = [];
  for (const { key } of keys) {
    const relative = objectFilePath(bucket, key);
    const file = path.join(dest, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    const response = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const hash = createHash("sha256");
    let size = 0;
    const body = response.Body as Readable;
    body.on("data", (chunk: Buffer) => {
      hash.update(chunk);
      size += chunk.length;
    });
    await pipeline(body, createWriteStream(file));
    entries.push({ bucket, key, size, sha256: hash.digest("hex"), file: relative.split(path.sep).join("/") });
  }
  return entries;
}
/**
 * Copies every object of BACKUP_BUCKETS into `dest/objects/<bucket>/…`
 * (count `null` when a bucket does not exist). `prefix` limits the listing
 * to keys that start with it; only the integration test sets it (its
 * `fixture-test-` objects), a backup copies everything.
 */
export async function copyBuckets(
  s3: S3Client,
  dest: string,
  prefix?: string,
): Promise<{ buckets: Record<string, number | null>; objects: ObjectEntry[] }> {
  const objects: ObjectEntry[] = [];
  const buckets: Record<string, number | null> = {};
  for (const bucket of BACKUP_BUCKETS) {
    const copied = await copyBucket(s3, bucket, dest, prefix);
    buckets[bucket] = copied === null ? null : copied.length;
    if (copied) objects.push(...copied);
    console.log(`[backup] bucket ${bucket}: ${copied === null ? "not found" : `${copied.length} objects`}`);
  }
  return { buckets, objects };
}
/** Pure: a problem for each REQUIRED_BUCKETS bucket that was not found. */
export function missingBucketProblems(buckets: Record<string, number | null>): string[] {
  return REQUIRED_BUCKETS.filter((bucket) => typeof buckets[bucket] !== "number").map((bucket) => `bucket ${bucket} not found; its objects are not in this backup`);
}
async function pgDumpVersion(): Promise<string> {
  const result = await runCommand(pgBin("pg_dump"), ["--version"], { echo: false });
  return result.output.trim();
}
export async function runBackup(ops: OpsEnv, dest: string): Promise<{ manifest: Record<string, unknown>; problems: string[] }> {
  assertOutsideRepo(dest);
  if (existsSync(dest) && readdirSync(dest).length > 0) throw new Error(`${PREFIX} ${dest} is not empty; choose a new folder.`);
  mkdirSync(dest, { recursive: true });
  const tempDir = mkdtempSync(path.join(tmpdir(), "mahira-backup-"));
  const caFile = path.join(tempDir, "supabase-root-2021.pem");
  writeFileSync(caFile, SUPABASE_ROOT_CA_2021);
  const started = Date.now();
  const problems: string[] = [];
  try {
    const version = await pgDumpVersion();
    const cmsCountsBefore = await cmsCounts(ops.OPS_CMS_DATABASE_URI);
    const appCountsBefore = await authCounts(ops.OPS_APP_DATABASE_URI);
    const cmsFile = await dump(connectionOf(ops.OPS_CMS_DATABASE_URI), caFile, ["--format=custom", "--schema=public"], path.join(dest, "cms.dump"));
    console.log(`[backup] cms.dump ${cmsFile.bytes} bytes; ${Object.keys(cmsCountsBefore).length} tables`);
    const appFile = await dump(
      connectionOf(ops.OPS_APP_DATABASE_URI),
      caFile,
      ["--format=custom", "--data-only", "--table=auth.users", "--table=auth.identities"],
      path.join(dest, "app-auth.dump"),
    );
    console.log(`[backup] app-auth.dump ${appFile.bytes} bytes; ${Object.entries(appCountsBefore).map(([name, n]) => `${name}=${n}`).join(" ")}`);
    const cmsCountsAfter = await cmsCounts(ops.OPS_CMS_DATABASE_URI);
    if (JSON.stringify(cmsCountsAfter) !== JSON.stringify(cmsCountsBefore)) problems.push("CMS row counts changed while the dump ran; rerun the backup");
    const s3 = new S3Client(storageClientConfig({ APP_SUPABASE_URL: ops.OPS_APP_SUPABASE_URL, APP_SUPABASE_S3_ACCESS_KEY_ID: ops.OPS_S3_ACCESS_KEY_ID, APP_SUPABASE_S3_SECRET_ACCESS_KEY: ops.OPS_S3_SECRET_ACCESS_KEY } as CmsEnv));
    const { buckets, objects } = await copyBuckets(s3, dest);
    problems.push(...missingBucketProblems(buckets));
    const manifest = {
      createdAtUtc: new Date().toISOString(),
      durationSeconds: Math.round((Date.now() - started) / 1000),
      pgDump: version,
      cms: { project: "mahira-cms", file: "cms.dump", bytes: cmsFile.bytes, sha256: cmsFile.sha256, tables: cmsCountsAfter },
      app: { project: "mahira.id", file: "app-auth.dump", bytes: appFile.bytes, sha256: appFile.sha256, counts: appCountsBefore },
      buckets,
      objects,
    };
    writeFileSync(path.join(dest, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    return { manifest, problems };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}
async function main(): Promise<number> {
  const { dest } = parseBackupArgs(process.argv.slice(2));
  const target = path.resolve(dest ?? defaultBackupDir());
  assertOutsideRepo(target);
  const ops = readOpsEnv();
  console.log(`[backup] destination ${target}`);
  const { manifest, problems } = await runBackup(ops, target);
  const objects = manifest.objects as ObjectEntry[];
  console.log(`[backup] objects: ${objects.length}, ${objects.reduce((sum, o) => sum + o.size, 0)} bytes; duration ${String(manifest.durationSeconds)} s`);
  console.log(`[backup] ${problems.length === 0 ? "PASS" : `FAIL (${problems.join("; ")})`}; manifest.json written`);
  return problems.length === 0 ? 0 : 1;
}
if (isEntryModule(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(`[backup] error: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    },
  );
}
