import { isLoopbackDatabase } from "../../payload/db/ssl";
import { CMS_ENV_NAMES, readCmsEnv } from "../../payload/env";

/**
 * Target guard of the DB integration tests and the E2E harness (M3-10;
 * since M4 PR-2, DECISIONS §2.23 decision 7: local test database only).
 *
 * Both Supabase projects are production since M4 (DECISIONS §2.22 decision
 * 3), so the tests that write CMS fixtures run against a local PostgreSQL
 * server only (`bun run db:local`). They refuse to run when:
 *   - `VERCEL_ENV` is set (any value): a Vercel build or runtime, never a test host;
 *   - the CMS env set is incomplete or absent;
 *   - `CMS_SUPABASE_DATABASE_URI` names a Supabase host, user or project ref
 *     anywhere (host, user, query), or does not connect to the loopback
 *     interface only (payload/db/ssl.ts isLoopbackDatabase).
 * The Supabase check runs on the raw string before any parsing decides, so
 * a pooler URI is refused before any connection. Messages name variables
 * only, never a value.
 */
export const MAHIRA_CMS_REF = "qnfzzymrceoubowfknvl";
export const MAHIRA_APP_REF = "dmtbieetvgkvncadbkmd";

/** Lower-case markers a test database URI must never contain (decoded or not). */
const SUPABASE_MARKERS = ["supabase.co", "supabase.com", MAHIRA_CMS_REF, MAHIRA_APP_REF] as const;

const PREFIX = "Integration tests refused:";

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** True when the URI names Supabase or one of the two production projects anywhere. */
export function namesSupabase(uri: string): boolean {
  const forms = [uri, decoded(uri)].map((text) => text.toLowerCase());
  return forms.some((text) => SUPABASE_MARKERS.some((marker) => text.includes(marker)));
}

/**
 * Why the URI is not a safe test database, or null when it is (loopback,
 * nothing of Supabase). The reason names the variable only.
 */
export function testDatabaseProblem(uri: string): string | null {
  if (namesSupabase(uri)) {
    return "CMS_SUPABASE_DATABASE_URI points at Supabase (a production project). Point it at the local test database (bun run db:local).";
  }
  if (!isLoopbackDatabase(uri)) {
    return "CMS_SUPABASE_DATABASE_URI is not a postgres URI on localhost/127.0.0.1/::1. Point it at the local test database (bun run db:local).";
  }
  return null;
}

export function assertSafeTestTarget(): void {
  if ((process.env.VERCEL_ENV ?? "") !== "") {
    throw new Error(`${PREFIX} VERCEL_ENV is set. Run them locally only, with VERCEL_ENV unset.`);
  }
  // Before anything else reads the URI: a Supabase target is refused even
  // when the rest of the set is incomplete.
  const rawUri = process.env.CMS_SUPABASE_DATABASE_URI ?? "";
  if (rawUri !== "" && namesSupabase(rawUri)) {
    throw new Error(`${PREFIX} ${testDatabaseProblem(rawUri)}`);
  }
  const missing = CMS_ENV_NAMES.filter((name) => (process.env[name] ?? "") === "");
  if (missing.length > 0) {
    throw new Error(
      `${PREFIX} CMS environment incomplete; missing: ${missing.join(", ")}. ` +
      `Set all of ${CMS_ENV_NAMES.join(", ")} (.env.local).`,
    );
  }
  let cms: ReturnType<typeof readCmsEnv>;
  try {
    cms = readCmsEnv();
  } catch {
    // readCmsEnv names variables only, but this guard does not rely on it.
    throw new Error(`${PREFIX} the CMS environment is rejected by payload/env.ts.`);
  }
  if (cms === null) {
    throw new Error(`${PREFIX} the CMS is off (payload/env.ts readCmsEnv returned null).`);
  }
  const problem = testDatabaseProblem(cms.CMS_SUPABASE_DATABASE_URI);
  if (problem) throw new Error(`${PREFIX} ${problem}`);
}
