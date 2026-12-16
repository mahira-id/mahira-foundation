import { sql, type PostgresAdapter } from "@payloadcms/db-postgres";
import type { Payload } from "payload";

import { closeTestPayload } from "../../tests/helpers/payload";
import { cmsEnvFromOps, describeDatabase, getPayloadFor, isEntryModule, makePoolReadOnly, readOnlySession, readOpsEnv } from "./env";

/**
 * Read-only preflight of the production CMS database `mahira-cms` (M4 PR-2;
 * the brief's checks before any remote run), through `.env.prod-ops`:
 *   - pg_stat_activity: connections to this database by state (pooler load);
 *   - staff guard: exactly two users, both Admin (the Owner and the second
 *     Admin he added, DECISIONS §2.28); no email printed;
 *   - the published About and Learning Hub globals hold no `[FIXTURE]` text.
 * Every pool client is read-only for its session first. Prints counts and
 * booleans only. Exit 0 when the guard holds and no fixture text is live.
 *
 * Usage: bun run ops:preflight
 */
const FIXTURE_TEXT = "[FIXTURE]";

type Row = Record<string, unknown>;

async function rows(payload: Payload, query: ReturnType<typeof sql>): Promise<Row[]> {
  const result = (await (payload.db as unknown as PostgresAdapter).drizzle.execute(query)) as unknown as { rows: Row[] };
  return result.rows;
}

export type PreflightFacts = {
  connections: Record<string, number>;
  readOnly: boolean;
  users: number;
  admins: number;
  aboutFixture: boolean;
  learningHubFixture: boolean;
};

/** The facts, read-only. Shared with the cleanup dry run. */
export async function preflightFacts(payload: Payload): Promise<PreflightFacts> {
  const connections: Record<string, number> = {};
  for (const row of await rows(payload, sql`SELECT coalesce(state, 'unknown') AS state, count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() GROUP BY 1 ORDER BY 1`)) {
    connections[String(row.state)] = Number(row.n);
  }
  const readOnly = await readOnlySession(payload);
  const users = await payload.find({ collection: "users", depth: 0, pagination: false, overrideAccess: true, select: { role: true } });
  const admins = users.docs.filter((user) => user.role === "admin").length;
  const fixture = async (slug: "about" | "learning-hub") =>
    JSON.stringify(await payload.findGlobal({ slug, draft: false, locale: "all", depth: 0, overrideAccess: true })).includes(FIXTURE_TEXT);
  return {
    connections,
    readOnly,
    users: users.totalDocs,
    admins,
    aboutFixture: await fixture("about"),
    learningHubFixture: await fixture("learning-hub"),
  };
}

export function preflightProblems(facts: PreflightFacts): string[] {
  const problems: string[] = [];
  if (!facts.readOnly) problems.push("the session is not read-only");
  if (facts.users !== 2 || facts.admins !== 2) problems.push(`staff guard: users=${facts.users} admins=${facts.admins} (expected 2 and 2)`);
  if (facts.aboutFixture) problems.push("the published About holds [FIXTURE] text");
  if (facts.learningHubFixture) problems.push("the published Learning Hub holds [FIXTURE] text");
  return problems;
}

async function main(): Promise<number> {
  const ops = readOpsEnv();
  console.log(`[preflight] mahira-cms ${describeDatabase(ops.OPS_CMS_DATABASE_URI)} (read-only session)`);
  let payload: Payload | undefined;
  try {
    payload = await getPayloadFor(cmsEnvFromOps(ops));
    await makePoolReadOnly(payload);
    const facts = await preflightFacts(payload);
    const total = Object.values(facts.connections).reduce((sum, n) => sum + n, 0);
    console.log(`[preflight] pg_stat_activity: total=${total} ${Object.entries(facts.connections).map(([state, n]) => `${state}=${n}`).join(" ")}`);
    console.log(`[preflight] read-only session: ${facts.readOnly}`);
    console.log(`[preflight] staff guard: users=${facts.users} admins=${facts.admins}`);
    console.log(`[preflight] published About has [FIXTURE]: ${facts.aboutFixture}; published Learning Hub has [FIXTURE]: ${facts.learningHubFixture}`);
    const problems = preflightProblems(facts);
    console.log(`[preflight] ${problems.length === 0 ? "PASS" : `FAIL (${problems.join("; ")})`}`);
    return problems.length === 0 ? 0 : 1;
  } finally {
    await closeTestPayload(payload);
  }
}

if (isEntryModule(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(`[preflight] error: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    },
  );
}
