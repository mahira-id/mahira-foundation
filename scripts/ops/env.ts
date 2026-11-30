import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { sql, type PostgresAdapter } from "@payloadcms/db-postgres";
import type { Payload } from "payload";

import type { CmsEnv } from "../../payload/env";
import { REPO_ROOT } from "../lib/processes";

/**
 * Production operations environment (M4 PR-2, DECISIONS §2.23 decision 9;
 * Owner answer 4, DECISIONS §2.24): the backup, preflight, migration and
 * cleanup scripts read the production credentials from `.env.prod-ops` in
 * the repository root, a file Next never reads (`.env.production.local`
 * would be read by `next build`) and git ignores (`.env*`). Nothing here
 * reads `.env.local` (no `loadEnv`).
 *
 *   OPS_CMS_DATABASE_URI      mahira-cms, session pooler 5432, no sslmode
 *   OPS_APP_DATABASE_URI      mahira.id, session pooler 5432, no sslmode
 *   OPS_APP_SUPABASE_URL      https://<APP ref>.supabase.co
 *   OPS_S3_ACCESS_KEY_ID      the local S3 key pair (P-A), not the Production pair
 *   OPS_S3_SECRET_ACCESS_KEY
 *
 * Every value is checked against the two production project refs, so a
 * swapped or foreign URI is refused before anything connects. Messages name
 * variables only, never a value.
 */
export const OPS_ENV_FILE = ".env.prod-ops";
export const CMS_REF = "qnfzzymrceoubowfknvl";
export const APP_REF = "dmtbieetvgkvncadbkmd";
export const OPS_ENV_NAMES = [
  "OPS_CMS_DATABASE_URI",
  "OPS_APP_DATABASE_URI",
  "OPS_APP_SUPABASE_URL",
  "OPS_S3_ACCESS_KEY_ID",
  "OPS_S3_SECRET_ACCESS_KEY",
] as const;

export type OpsEnv = Record<(typeof OPS_ENV_NAMES)[number], string>;

const PREFIX = "Ops script refused:";

/** True when the postgres URI belongs to the project `ref` (pooler user `postgres.<ref>` or host `db.<ref>.supabase.co`). */
function isProjectDatabase(uri: string, ref: string): boolean {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") return false;
  let user = url.username;
  try {
    user = decodeURIComponent(url.username);
  } catch {
    // keep the raw user name
  }
  const host = url.hostname.toLowerCase();
  const supabaseHost = host.endsWith(".supabase.com") || host.endsWith(".supabase.co");
  return supabaseHost && (user === `postgres.${ref}` || host === `db.${ref}.supabase.co`);
}

/**
 * Checks a parsed `.env.prod-ops`: every variable set, each URI on its own
 * production project, no `sslmode` (pg would replace the verified CA) and
 * no `host`/`hostaddr` override. Returns the values; throws naming variables only.
 */
export function validateOpsEnv(values: Record<string, string | undefined>): OpsEnv {
  const missing = OPS_ENV_NAMES.filter((name) => (values[name] ?? "") === "");
  if (missing.length > 0) throw new Error(`${PREFIX} ${OPS_ENV_FILE} is missing: ${missing.join(", ")}.`);
  const env = Object.fromEntries(OPS_ENV_NAMES.map((name) => [name, values[name] as string])) as OpsEnv;
  for (const [name, ref, other] of [
    ["OPS_CMS_DATABASE_URI", CMS_REF, APP_REF],
    ["OPS_APP_DATABASE_URI", APP_REF, CMS_REF],
  ] as const) {
    const uri = env[name];
    if (!isProjectDatabase(uri, ref) || uri.includes(other)) {
      throw new Error(`${PREFIX} ${name} does not point at its production project (ref ${ref}).`);
    }
    const params = new URL(uri).searchParams;
    if (params.has("sslmode") || params.has("host") || params.has("hostaddr")) {
      throw new Error(`${PREFIX} ${name} must not set sslmode, host or hostaddr (TLS is verified against the Supabase CA).`);
    }
  }
  let appHost = "";
  try {
    const url = new URL(env.OPS_APP_SUPABASE_URL);
    if (url.protocol === "https:") appHost = url.hostname;
  } catch {
    // reported below
  }
  if (appHost !== `${APP_REF}.supabase.co`) {
    throw new Error(`${PREFIX} OPS_APP_SUPABASE_URL is not https://${APP_REF}.supabase.co.`);
  }
  return env;
}

/** Reads and checks `.env.prod-ops`; never touches process.env. */
export function readOpsEnv(file: string = path.join(REPO_ROOT, OPS_ENV_FILE)): OpsEnv {
  if ((process.env.VERCEL_ENV ?? "") !== "") throw new Error(`${PREFIX} VERCEL_ENV is set. Run the ops scripts on the Owner's machine only.`);
  if (!existsSync(file)) throw new Error(`${PREFIX} ${OPS_ENV_FILE} not found in the repository root.`);
  return validateOpsEnv(parseEnv(readFileSync(file, "utf8")));
}

/**
 * The five CMS variables payload/env.ts reads, from the ops env, with a
 * random PAYLOAD_SECRET for this run only (Local API calls with
 * overrideAccess sign nothing that outlives the run).
 */
export function cmsEnvFromOps(ops: OpsEnv): CmsEnv {
  return {
    PAYLOAD_SECRET: randomBytes(32).toString("base64url"),
    CMS_SUPABASE_DATABASE_URI: ops.OPS_CMS_DATABASE_URI,
    APP_SUPABASE_URL: ops.OPS_APP_SUPABASE_URL,
    APP_SUPABASE_S3_ACCESS_KEY_ID: ops.OPS_S3_ACCESS_KEY_ID,
    APP_SUPABASE_S3_SECRET_ACCESS_KEY: ops.OPS_S3_SECRET_ACCESS_KEY,
  };
}

type QueryClient = { query: (text: string) => Promise<unknown> };
type Pool = {
  idleCount: number;
  connect: () => Promise<QueryClient & { release: () => void }>;
  options: { onConnect?: (client: QueryClient) => Promise<void> };
};

/**
 * Makes every pool client that can run a query read-only (or writable
 * again) for its session (`SET default_transaction_read_only = on|off`):
 * new clients through pg-pool's `onConnect`, the idle ones now. The client
 * Payload checks out at connect is held and never runs a query
 * (@payloadcms/db-postgres 3.93.0 connect.js). Needs a session pooler
 * (5432) or a direct connection; the transaction pooler would drop the
 * session setting. Callers check the result with `SHOW` (readOnlySession).
 */
export async function makePoolReadOnly(payload: Payload, on = true): Promise<void> {
  const pool = (payload.db as unknown as { pool?: Pool }).pool;
  if (!pool) throw new Error("Ops script: no database pool to make read-only.");
  const statement = `SET default_transaction_read_only = ${on ? "on" : "off"}`;
  pool.options.onConnect = async (client) => {
    await client.query(statement);
  };
  const idle = await Promise.all(Array.from({ length: pool.idleCount }, () => pool.connect()));
  try {
    for (const client of idle) await client.query(statement);
  } finally {
    for (const client of idle) client.release();
  }
}

/**
 * A Payload Local API instance for a CMS database chosen by the caller: the
 * CMS variables are set (overriding anything already in process.env) before
 * the config is imported, because the config reads them at import time.
 * NODE_ENV=production keeps getPayload from rewriting payload-types.ts and
 * from opening the dev HMR socket.
 */
export async function getPayloadFor(cmsEnv: CmsEnv): Promise<Payload> {
  Object.assign(process.env, cmsEnv);
  delete process.env.VERCEL_ENV;
  process.env.PAYLOAD_TS_OUTPUT_PATH = path.join(tmpdir(), "mahira-ops-payload-types.ts");
  process.env.DISABLE_PAYLOAD_HMR = "true";
  (process.env as Record<string, string>).NODE_ENV = "production";
  const { getPayload } = await import("payload");
  const { default: config } = await import("@payload-config");
  return getPayload({ config });
}

/** `SHOW default_transaction_read_only` on a pool client: true when it is `on`. */
export async function readOnlySession(payload: Payload): Promise<boolean> {
  const result = (await (payload.db as unknown as PostgresAdapter).drizzle.execute(sql`SHOW default_transaction_read_only`)) as unknown as {
    rows: Array<Record<string, unknown>>;
  };
  return String(result.rows[0]?.default_transaction_read_only) === "on";
}

/** True when the module at `moduleUrl` is the script node was started with (not imported by a test). */
export function isEntryModule(moduleUrl: string): boolean {
  const entry = process.argv[1];
  return entry !== undefined && path.resolve(entry) === path.resolve(fileURLToPath(moduleUrl));
}

/** Host and port of a postgres URI, for log lines (never the user or password). */
export function describeDatabase(uri: string): string {
  try {
    const url = new URL(uri);
    return `${url.hostname}:${url.port || "5432"}`;
  } catch {
    return "(unreadable URI)";
  }
}
