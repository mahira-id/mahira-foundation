import { DeleteObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import type { CollectionSlug, Payload } from "payload";
import { loadEnv } from "payload/node";

import { storedObjectKey } from "../../lib/cms/publication-file-storage";
import { SUPABASE_ROOT_CA_2021 } from "../../payload/db/supabase-root-ca";
import { CMS_ENV_NAMES, type CmsEnv } from "../../payload/env";
import { FILES_BUCKET, MEDIA_BUCKET, storageClientConfig } from "../../payload/storage";
import { isTestEmail } from "../../tests/helpers/fixtures";
import { closeTestPayload } from "../../tests/helpers/payload";
import { assertSafeTestTarget } from "../../tests/helpers/target-guard";
import {
  CLEANUP_BUCKETS,
  CLEANUP_GLOBALS,
  CleanupRefused,
  LOCAL_OBJECT_PREFIX,
  RECORD_ORDER,
  describePlan,
  executeRefusal,
  holdsFixtureText,
  planCleanup,
  type BucketObject,
  type CleanupCollection,
  type CleanupPlan,
  type CleanupTarget,
  type Inventory,
  type InventoryRecord,
} from "./cleanup-plan";
import { cmsEnvFromOps, describeDatabase, getPayloadFor, isEntryModule, makePoolReadOnly, readOnlySession, readOpsEnv } from "./env";
import { preflightFacts, preflightProblems, type PreflightFacts } from "./preflight";
/**
 * The preflight problems that block a cleanup. The preflight staff guard is
 * left out: it expects the Production staff (two Admins since 2026-12-16,
 * DECISIONS §2.28), while planCleanup keeps its own guard (exactly one
 * non-fixture Admin), so the result for every target is the one before that
 * change: the local test database (one Admin) passes, Production (two
 * Admins) is refused before any plan.
 */
export function cleanupPreflightProblems(facts: PreflightFacts): string[] {
  return preflightProblems(facts).filter((problem) => !problem.startsWith("staff guard:"));
}

/**
 * Pre-go-live cleanup (M4 PR-2, DECISIONS §2.23 decision 11; Owner answers
 * 6 and 13, DECISIONS §2.24). The plan and its order: scripts/ops/cleanup-plan.ts.
 *
 *   bun run ops:cleanup --target prod                         dry run (default): read-only
 *   bun run ops:cleanup --target prod --execute --expect <h>  only after the Owner wrote "jalan"
 *                                                             on the dry-run list with hash <h>
 *   --target local                                            the local test database (.env.local
 *                                                             behind the test target guard); used by
 *                                                             the integration area `cleanup`
 *
 * Dry run: every pool client is read-only (`SET default_transaction_read_only
 * = on`, checked with SHOW before anything is listed), the buckets are only
 * listed, the Auth count (prod) runs on a read-only session. It prints the
 * preflight facts, every record, version and object it would delete and the
 * plan's SHA-256. Execute: the same inventory and plan, still read-only; a
 * different hash refuses before any write. Then the deletes run through the
 * Local API (`overrideAccess: true`, so hooks and the storage plugin's object
 * deletes run), `payload.db.deleteVersions` removes the listed global
 * versions, the listed direct objects are deleted (locally only keys under
 * LOCAL_OBJECT_PREFIX), and a read-only verification prints what is left.
 * Supabase Auth accounts are only counted, never deleted here.
 */
type Args = { target: CleanupTarget; execute: boolean; expect?: string };

export function parseCleanupArgs(argv: string[]): Args {
  const allowed = new Set(["--target", "--execute", "--expect"]);
  for (const arg of argv) {
    if (arg.startsWith("--") && !allowed.has(arg)) throw new Error(`Unknown option ${arg}`);
  }
  const valueOf = (flag: string) => {
    const index = argv.indexOf(flag);
    return index === -1 ? undefined : argv[index + 1];
  };
  const target = valueOf("--target");
  if (target !== "prod" && target !== "local") throw new Error("--target prod or --target local is required.");
  const execute = argv.includes("--execute");
  const expect = valueOf("--expect");
  if (execute && (expect === undefined || expect.startsWith("--"))) throw new Error("--execute needs --expect <hash> from the approved dry run.");
  if (!execute && expect !== undefined) throw new Error("--expect only goes with --execute.");
  return { target, execute, expect };
}

type Doc = Record<string, unknown>;

/** A localized value read with `locale: "all"`: the Indonesian text, else the English one. */
function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const map = value as Record<string, unknown>;
    for (const locale of ["id", "en"]) if (typeof map[locale] === "string" && map[locale] !== "") return map[locale] as string;
  }
  return "";
}

function quoted(value: unknown): string {
  return JSON.stringify(text(value));
}

async function findAll(payload: Payload, collection: CleanupCollection, localized: boolean): Promise<Doc[]> {
  const result = await payload.find({
    collection: collection as CollectionSlug,
    depth: 0,
    pagination: false,
    overrideAccess: true,
    ...(localized ? { locale: "all" as const } : {}),
  });
  return result.docs as unknown as Doc[];
}

function objectOf(bucket: string, doc: Doc): InventoryRecord["object"] {
  try {
    return { bucket, key: storedObjectKey({ id: Number(doc.id), filename: doc.filename as string, prefix: doc.prefix as string, _objectKey: doc._objectKey as string }) };
  } catch {
    return null;
  }
}

function label(collection: CleanupCollection, doc: Doc): string {
  switch (collection) {
    case "publications":
      return `slug=${String(doc.slug)} locale=${String(doc.locale)} title=${quoted(doc.title)}`;
    case "learning-resources":
      return `type=${String(doc.type)} slug=${text(doc.slug) || "-"} title=${quoted(doc.title)}`;
    case "toolkit-files":
    case "publication-files":
      return `filename=${String(doc.filename)}`;
    case "media":
      return `filename=${String(doc.filename)} prefix=${String(doc.prefix ?? "")}`;
    case "authors":
      return `slug=${String(doc.slug)} name=${quoted(doc.displayName)}`;
    case "topics":
    case "publication-types":
      return `slug=${String(doc.slug)} name=${quoted(doc.name)}`;
    case "translation-groups":
      return `label=${quoted(doc.label)}`;
    case "publication-slugs":
      return `locale=${String(doc.locale)} slug=${String(doc.slug)} publication=${String(doc.publication)}`;
  }
}

async function listBucket(s3: S3Client, bucket: string): Promise<BucketObject[] | null> {
  const objects: BucketObject[] = [];
  let token: string | undefined;
  try {
    do {
      const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));
      for (const item of page.Contents ?? []) if (item.Key) objects.push({ bucket, key: item.Key, size: item.Size ?? 0 });
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
  } catch (error) {
    const name = (error as { name?: string; Code?: string }).name ?? "";
    if (name === "NoSuchBucket" || (error as { Code?: string }).Code === "NoSuchBucket") return null;
    throw new Error(`listing bucket ${bucket} failed: ${name || "Error"}`);
  }
  return objects;
}

type PgClient = { connect: () => Promise<void>; query: (text: string) => Promise<{ rows: Array<Record<string, unknown>> }>; end: () => Promise<void> };

/** Supabase Auth account counts of the APP project, on a read-only session. */
async function countAuthUsers(payload: Payload, uri: string): Promise<{ total: number; fixture: number }> {
  const { Client } = (payload.db as unknown as { pg: { Client: new (config: object) => PgClient } }).pg;
  const client = new Client({ connectionString: uri, ssl: { ca: SUPABASE_ROOT_CA_2021 } });
  await client.connect();
  try {
    await client.query("SET default_transaction_read_only = on");
    const { rows } = await client.query(
      "SELECT count(*)::int AS total, count(*) FILTER (WHERE email LIKE 'fixture-test-%')::int AS fixture FROM auth.users",
    );
    return { total: Number(rows[0]?.total ?? 0), fixture: Number(rows[0]?.fixture ?? 0) };
  } finally {
    await client.end();
  }
}

const LOCALIZED: ReadonlySet<CleanupCollection> = new Set(["learning-resources", "authors", "topics", "publication-types"]);
const FILE_BUCKET_OF: Partial<Record<CleanupCollection, string>> = { "toolkit-files": FILES_BUCKET, "publication-files": FILES_BUCKET, media: MEDIA_BUCKET };

export async function readInventory(
  payload: Payload,
  s3: S3Client,
  target: CleanupTarget,
  authUsers: () => Promise<Inventory["authUsers"]>,
): Promise<Inventory> {
  const staff = await payload.find({ collection: "users", depth: 0, pagination: false, overrideAccess: true, select: { role: true, email: true } });
  const users = staff.docs.map((doc) => ({
    id: Number(doc.id),
    role: typeof doc.role === "string" ? doc.role : null,
    fixture: typeof doc.email === "string" && isTestEmail(doc.email),
  }));
  const records = {} as Inventory["records"];
  for (const collection of RECORD_ORDER) {
    const bucket = FILE_BUCKET_OF[collection];
    records[collection] = (await findAll(payload, collection, LOCALIZED.has(collection))).map((doc) => ({
      id: Number(doc.id),
      label: label(collection, doc),
      ...(bucket ? { object: objectOf(bucket, doc), filename: typeof doc.filename === "string" ? doc.filename : null } : {}),
      ...(collection === "publication-slugs" ? { publication: typeof doc.publication === "number" ? doc.publication : null } : {}),
    }));
  }
  const versions: Inventory["versions"] = [];
  for (const global of CLEANUP_GLOBALS) {
    const found = await payload.findGlobalVersions({ slug: global, depth: 0, pagination: false, locale: "all", overrideAccess: true });
    for (const doc of found.docs as unknown as Doc[]) {
      versions.push({
        global,
        id: Number(doc.id),
        latest: doc.latest === true,
        fixture: holdsFixtureText(doc.version),
        createdAt: String(doc.createdAt),
      });
    }
  }
  const buckets: Inventory["buckets"] = {};
  for (const bucket of CLEANUP_BUCKETS) buckets[bucket] = await listBucket(s3, bucket);
  return { target, users, records, versions, buckets, authUsers: await authUsers() };
}

/** What is left after an execute: every planned record, version and object must be gone. */
function leftovers(plan: CleanupPlan, after: Inventory): string[] {
  const problems: string[] = [];
  for (const step of plan.steps) {
    if (after.records[step.collection].some((record) => record.id === step.id)) problems.push(`${step.collection} id=${step.id} still exists`);
  }
  for (const version of plan.versions) {
    if (after.versions.some((candidate) => candidate.global === version.global && candidate.id === version.id)) problems.push(`${version.global} version id=${version.id} still exists`);
  }
  for (const object of [...plan.objectsWithRecords, ...plan.objectsDirect]) {
    if ((after.buckets[object.bucket] ?? []).some((candidate) => candidate.key === object.key)) problems.push(`${object.bucket}/${object.key} still exists`);
  }
  if (after.users.length !== 1 || after.users[0]?.id !== plan.keepAdminId) problems.push("the Admin is not the only user any more");
  return problems;
}

async function execute(payload: Payload, s3: S3Client, plan: CleanupPlan): Promise<void> {
  for (const step of plan.steps) {
    await payload.delete({ collection: step.collection as CollectionSlug, id: step.id, overrideAccess: true });
    console.log(`[cleanup] deleted ${step.collection} id=${step.id}`);
  }
  for (const global of CLEANUP_GLOBALS) {
    const ids = plan.versions.filter((version) => version.global === global).map((version) => version.id);
    if (ids.length === 0) continue;
    await payload.db.deleteVersions({ globalSlug: global, where: { id: { in: ids } } });
    console.log(`[cleanup] deleted ${ids.length} ${global} version(s)`);
  }
  for (const object of plan.objectsDirect) {
    if (plan.target === "local" && !object.key.slice(object.key.lastIndexOf("/") + 1).startsWith(LOCAL_OBJECT_PREFIX)) {
      throw new CleanupRefused(`local target: ${object.bucket}/${object.key} is outside ${LOCAL_OBJECT_PREFIX}`);
    }
    await s3.send(new DeleteObjectCommand({ Bucket: object.bucket, Key: object.key }));
    console.log(`[cleanup] deleted object ${object.bucket}/${object.key}`);
  }
}

async function connect(target: CleanupTarget): Promise<{ payload: Payload; s3: S3Client; authUsers: () => Promise<Inventory["authUsers"]>; where: string }> {
  if (target === "prod") {
    const ops = readOpsEnv();
    const cms = cmsEnvFromOps(ops);
    const payload = await getPayloadFor(cms);
    const s3 = new S3Client(storageClientConfig(cms as CmsEnv));
    return { payload, s3, authUsers: () => countAuthUsers(payload, ops.OPS_APP_DATABASE_URI), where: `mahira-cms ${describeDatabase(ops.OPS_CMS_DATABASE_URI)}` };
  }
  loadEnv();
  assertSafeTestTarget();
  const cms = Object.fromEntries(CMS_ENV_NAMES.map((name) => [name, process.env[name] as string])) as CmsEnv;
  const payload = await getPayloadFor(cms);
  const s3 = new S3Client(storageClientConfig(cms));
  return { payload, s3, authUsers: async () => null, where: `local test database ${describeDatabase(cms.CMS_SUPABASE_DATABASE_URI as string)}` };
}

async function main(): Promise<number> {
  const args = parseCleanupArgs(process.argv.slice(2));
  console.log(`[cleanup] target=${args.target} mode=${args.execute ? "EXECUTE" : "dry run (read-only)"}`);
  let payload: Payload | undefined;
  let s3: S3Client | undefined;
  try {
    const connection = await connect(args.target);
    payload = connection.payload;
    s3 = connection.s3;
    console.log(`[cleanup] ${connection.where}`);
    await makePoolReadOnly(payload);
    if (!(await readOnlySession(payload))) throw new CleanupRefused("the session is not read-only; nothing listed");
    const facts = await preflightFacts(payload);
    const problems = cleanupPreflightProblems(facts);
    const total = Object.values(facts.connections).reduce((sum, n) => sum + n, 0);
    console.log(`[cleanup] preflight: pg_stat_activity total=${total}; read-only=${facts.readOnly}; users=${facts.users} admins=${facts.admins}; published About [FIXTURE]=${facts.aboutFixture}; published Learning Hub [FIXTURE]=${facts.learningHubFixture}`);
    const inventory = await readInventory(payload, s3, args.target, connection.authUsers);
    const plan = planCleanup(inventory);
    for (const line of describePlan(plan, inventory.authUsers, inventory.buckets)) console.log(line);
    if (!args.execute) {
      console.log(`[cleanup] dry run: nothing deleted.${problems.length > 0 ? ` Preflight problems: ${problems.join("; ")}.` : ""}`);
      return 0;
    }
    const refusal = executeRefusal(plan, args.expect) ?? (problems.length > 0 ? `preflight: ${problems.join("; ")}` : null);
    if (refusal) {
      console.error(`[cleanup] refused: ${refusal}. Nothing deleted.`);
      return 1;
    }
    await makePoolReadOnly(payload, false);
    await execute(payload, s3, plan);
    await makePoolReadOnly(payload);
    if (!(await readOnlySession(payload))) throw new CleanupRefused("verification session is not read-only");
    const after = await readInventory(payload, s3, args.target, connection.authUsers);
    const left = leftovers(plan, after);
    const counts = RECORD_ORDER.map((collection) => `${collection}=${after.records[collection].length}`).join(" ");
    console.log(`[cleanup] after: users=${after.users.length} ${counts}; global versions=${after.versions.length}`);
    console.log(`[cleanup] verify: ${left.length === 0 ? "PASS" : `FAIL (${left.join("; ")})`}`);
    return left.length === 0 ? 0 : 1;
  } finally {
    s3?.destroy();
    await closeTestPayload(payload);
  }
}

if (isEntryModule(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(`[cleanup] error: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
      process.exitCode = 1;
    },
  );
}
