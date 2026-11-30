import type { Migration, Payload } from "payload";

import { migrations } from "../../payload/migrations";
import { closeTestPayload } from "../../tests/helpers/payload";
import { cmsEnvFromOps, describeDatabase, getPayloadFor, isEntryModule, makePoolReadOnly, readOnlySession, readOpsEnv } from "./env";

/**
 * Migration status and apply for the production CMS database `mahira-cms`
 * (M4 PR-2, DECISIONS §2.22 decision 6, §2.23 decision 9), through
 * `.env.prod-ops`. Payload does not migrate on a Vercel build, so a new
 * migration reaches Production only through this script.
 *
 *   bun run ops:migrate                              read-only: lists the pending migrations
 *   bun run ops:migrate --apply --expect <a,b,...>   applies them, only when the pending list
 *                                                    is exactly <a,b,...> (after the Owner's "jalan")
 *
 * The source is payload/migrations/index.ts, the list Payload's own
 * `migrate` reads from the same folder. A row with batch -1 (dev push) makes
 * Payload prompt and lose data, so the script refuses to apply then.
 * Never runs `migrate:reset`, `migrate:fresh` or `down`.
 */
export type MigrationState = { pending: string[]; devPush: number };

export async function migrationState(payload: Payload): Promise<MigrationState> {
  const ran = await payload.find({ collection: "payload-migrations", depth: 0, limit: 0, pagination: false, overrideAccess: true });
  const names = new Set(ran.docs.map((doc) => String(doc.name)));
  return {
    pending: migrations.map((migration) => migration.name).filter((name) => !names.has(name)),
    devPush: ran.docs.filter((doc) => doc.batch === -1).length,
  };
}

/** Why `--apply --expect` must not run, or null. Pure. */
export function applyRefusal(state: MigrationState, expected: string[]): string | null {
  if (state.devPush > 0) return `${state.devPush} dev-push row(s) (batch -1) in payload_migrations`;
  if (state.pending.length === 0) return "nothing is pending";
  if (expected.join(",") !== state.pending.join(",")) return `--expect does not equal the pending list (${state.pending.join(",")})`;
  return null;
}

function parseArgs(argv: string[]): { apply: boolean; expected: string[] } {
  for (const arg of argv) {
    if (arg.startsWith("--") && arg !== "--apply" && arg !== "--expect") throw new Error(`Unknown option ${arg}`);
  }
  const apply = argv.includes("--apply");
  const index = argv.indexOf("--expect");
  const expected = index === -1 ? [] : (argv[index + 1] ?? "").split(",").map((name) => name.trim()).filter(Boolean);
  if (apply && expected.length === 0) throw new Error("--apply needs --expect <names>, the pending list the Owner approved.");
  return { apply, expected };
}

async function main(): Promise<number> {
  const { apply, expected } = parseArgs(process.argv.slice(2));
  const ops = readOpsEnv();
  console.log(`[migrate] mahira-cms ${describeDatabase(ops.OPS_CMS_DATABASE_URI)}; mode: ${apply ? "APPLY" : "list (read-only)"}`);
  let payload: Payload | undefined;
  try {
    payload = await getPayloadFor(cmsEnvFromOps(ops));
    if (!apply) {
      await makePoolReadOnly(payload);
      if (!(await readOnlySession(payload))) throw new Error("the session is not read-only; nothing listed.");
    }
    const before = await migrationState(payload);
    console.log(`[migrate] pending (${before.pending.length}): ${before.pending.join(", ") || "none"}; dev-push rows: ${before.devPush}`);
    if (!apply) return 0;
    const refusal = applyRefusal(before, expected);
    if (refusal) {
      console.error(`[migrate] refused: ${refusal}. Nothing applied.`);
      return 1;
    }
    // Same list Payload's CLI reads from the folder; typed as Payload's Migration.
    await payload.db.migrate({ migrations: migrations as unknown as Migration[] });
    const after = await migrationState(payload);
    console.log(`[migrate] applied; pending now (${after.pending.length}): ${after.pending.join(", ") || "none"}`);
    return after.pending.length === 0 ? 0 : 1;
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
      console.error(`[migrate] error: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    },
  );
}
