import { createHash } from "node:crypto";

/**
 * Pre-go-live cleanup plan (M4 PR-2, DECISIONS §2.22 decision 15, §2.23
 * decision 11; Owner answers 6 and 13, DECISIONS §2.24). Pure: an inventory
 * read by scripts/ops/cleanup.ts goes in, an ordered plan and its SHA-256
 * come out. Nothing here reads or writes a database or a bucket.
 *
 * Kept: the one Admin (the Owner; never named, only its id), the `about`
 * and `learning-hub` globals with their published and latest versions, the
 * migration and preference tables. Deleted, in this order (each step after
 * the records that point to it, so Payload's hooks allow the delete):
 *   1. publications (their slug history rows and versions go with them)
 *   2. learning-resources
 *   3. toolkit-files, 4. publication-files, 5. media (the storage plugin
 *      deletes each record's object in the configured bucket)
 *   6. authors, 7. topics, 8. publication-types, 9. translation-groups,
 *   10. publication-slugs rows that no deleted publication takes along
 *   11. non-latest versions of `about` and `learning-hub` that hold `[FIXTURE]`
 *   12. bucket objects no deleted record takes along (prod: every object
 *       left in `publication-files`, `media`, `spike-m2-public`; local: only
 *       keys starting with LOCAL_OBJECT_PREFIX, the other objects are
 *       production data and are never touched)
 *
 * Refusals: not exactly one user, or that user not an Admin, or a fixture
 * account; locally, a file record whose name does not start with
 * `fixture-test-` (its object would be a production object).
 */
export type CleanupTarget = "prod" | "local";

export const RECORD_ORDER = [
  "publications",
  "learning-resources",
  "toolkit-files",
  "publication-files",
  "media",
  "authors",
  "topics",
  "publication-types",
  "translation-groups",
  "publication-slugs",
] as const;
export type CleanupCollection = (typeof RECORD_ORDER)[number];
export const FILE_COLLECTIONS = ["toolkit-files", "publication-files", "media"] as const satisfies readonly CleanupCollection[];
export const CLEANUP_GLOBALS = ["about", "learning-hub"] as const;
export type CleanupGlobal = (typeof CLEANUP_GLOBALS)[number];

/** Buckets whose objects the cleanup lists (prod deletes every object left in them). */
export const CLEANUP_BUCKETS = ["publication-files", "media", "spike-m2-public"] as const;
export const FIXTURE_PREFIX = "fixture-test-";
/** Local runs delete direct objects only under this prefix (the `cleanup` integration area's own objects). */
export const LOCAL_OBJECT_PREFIX = "fixture-test-cleanup-";
export const FIXTURE_TEXT = "[FIXTURE]";

export type ObjectRef = { bucket: string; key: string };
export type BucketObject = ObjectRef & { size: number };
export type InventoryRecord = {
  id: number;
  label: string;
  /** File records: the object the storage plugin deletes with the record (null when the name is unusable). */
  object?: ObjectRef | null;
  /** File records: the stored file name, for the local fixture check. */
  filename?: string | null;
  /** publication-slugs rows: the publication they belong to. */
  publication?: number | null;
};
export type InventoryVersion = { global: CleanupGlobal; id: number; latest: boolean; fixture: boolean; createdAt: string };
export type InventoryUser = { id: number; role: string | null; fixture: boolean };
export type Inventory = {
  target: CleanupTarget;
  users: InventoryUser[];
  records: Record<CleanupCollection, InventoryRecord[]>;
  versions: InventoryVersion[];
  /** Objects per bucket; null when the bucket does not exist. */
  buckets: Record<string, BucketObject[] | null>;
  /** Supabase Auth accounts of the APP project (prod only; read-only count). */
  authUsers: { total: number; fixture: number } | null;
};

export type PlanStep = { collection: CleanupCollection; id: number; label: string };
export type PlanVersion = { global: CleanupGlobal; id: number; createdAt: string };
export type PlanObject = BucketObject & { via: string };
export type CleanupPlan = {
  target: CleanupTarget;
  keepAdminId: number;
  steps: PlanStep[];
  /** publication-slugs rows the deleted publications take along (not separate steps). */
  slugRowsWithPublications: number;
  versions: PlanVersion[];
  /** Objects the storage plugin deletes with their record. */
  objectsWithRecords: PlanObject[];
  /** Objects deleted directly. */
  objectsDirect: BucketObject[];
  /** Local only: objects in the buckets that are not touched (production data). */
  objectsUntouched: number;
  hash: string;
};

export class CleanupRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CleanupRefused";
  }
}

function sameObject(a: ObjectRef, b: ObjectRef): boolean {
  return a.bucket === b.bucket && a.key === b.key;
}

function baseName(key: string): string {
  return key.slice(key.lastIndexOf("/") + 1);
}

/** The plan for an inventory; throws CleanupRefused when the guard does not hold. */
export function planCleanup(inventory: Inventory): CleanupPlan {
  const { target, users } = inventory;
  const admin = users[0];
  if (users.length !== 1 || !admin || admin.role !== "admin" || admin.fixture) {
    const admins = users.filter((user) => user.role === "admin").length;
    throw new CleanupRefused(`staff guard: users=${users.length} admins=${admins} (expected exactly one non-fixture Admin)`);
  }
  if (target === "local") {
    for (const collection of FILE_COLLECTIONS) {
      for (const record of inventory.records[collection]) {
        if (!(record.filename ?? "").startsWith(FIXTURE_PREFIX)) {
          throw new CleanupRefused(`local target: ${collection} id=${record.id} is not a fixture-test- file (its object could be production data)`);
        }
      }
    }
  }

  const byId = (a: { id: number }, b: { id: number }) => a.id - b.id;
  const deletedPublications = new Set(inventory.records.publications.map((record) => record.id));
  const steps: PlanStep[] = [];
  let slugRowsWithPublications = 0;
  for (const collection of RECORD_ORDER) {
    for (const record of [...inventory.records[collection]].sort(byId)) {
      if (collection === "publication-slugs" && record.publication != null && deletedPublications.has(record.publication)) {
        slugRowsWithPublications++;
        continue;
      }
      steps.push({ collection, id: record.id, label: record.label });
    }
  }

  const versions = inventory.versions
    .filter((version) => !version.latest && version.fixture)
    .sort((a, b) => CLEANUP_GLOBALS.indexOf(a.global) - CLEANUP_GLOBALS.indexOf(b.global) || a.id - b.id)
    .map(({ global, id, createdAt }) => ({ global, id, createdAt }));

  const owned: Array<ObjectRef & { via: string }> = [];
  for (const collection of FILE_COLLECTIONS) {
    for (const record of inventory.records[collection]) {
      if (record.object) owned.push({ ...record.object, via: `${collection} id=${record.id}` });
    }
  }
  const objectsWithRecords: PlanObject[] = [];
  const objectsDirect: BucketObject[] = [];
  let objectsUntouched = 0;
  for (const bucket of CLEANUP_BUCKETS) {
    const objects = [...(inventory.buckets[bucket] ?? [])].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    for (const object of objects) {
      const owner = owned.find((candidate) => sameObject(candidate, object));
      if (owner) objectsWithRecords.push({ ...object, via: owner.via });
      else if (target === "prod" || baseName(object.key).startsWith(LOCAL_OBJECT_PREFIX)) objectsDirect.push(object);
      else objectsUntouched++;
    }
  }

  const content = { target, keepAdminId: admin.id, steps, slugRowsWithPublications, versions, objectsWithRecords, objectsDirect };
  const hash = createHash("sha256").update(JSON.stringify(content)).digest("hex");
  return { ...content, objectsUntouched, hash };
}

/** Why `--execute --expect <hash>` must not run, or null. */
export function executeRefusal(plan: CleanupPlan, expected: string | undefined): string | null {
  if (!expected || !/^[0-9a-f]{64}$/.test(expected)) return "--expect needs the 64-character hash of the approved dry run";
  if (expected !== plan.hash) return "the plan changed since the approved dry run (hash differs); run the dry run again and get a new approval";
  return null;
}

/** True when the JSON of a value holds the fixture marker. */
export function holdsFixtureText(value: unknown): boolean {
  return JSON.stringify(value ?? null).includes(FIXTURE_TEXT);
}

/** Dry-run lines: every record, version and object, the Admin by id only. */
export function describePlan(plan: CleanupPlan, authUsers: Inventory["authUsers"], buckets: Inventory["buckets"]): string[] {
  const lines: string[] = [];
  lines.push(`target: ${plan.target}`);
  lines.push(`Admin id=${plan.keepAdminId}, dipertahankan (kept); globals about and learning-hub kept (published and latest versions untouched)`);
  lines.push(`records to delete: ${plan.steps.length} (+ ${plan.slugRowsWithPublications} slug history rows removed with their publications)`);
  for (const collection of RECORD_ORDER) {
    const steps = plan.steps.filter((step) => step.collection === collection);
    lines.push(`  ${collection}: ${steps.length}`);
    for (const step of steps) lines.push(`    - ${collection} id=${step.id} ${step.label}`);
  }
  lines.push(`global versions to delete (not latest, hold ${FIXTURE_TEXT}): ${plan.versions.length}`);
  for (const version of plan.versions) lines.push(`    - ${version.global} version id=${version.id} createdAt=${version.createdAt}`);
  lines.push(`bucket objects deleted with their record: ${plan.objectsWithRecords.length}`);
  for (const object of plan.objectsWithRecords) lines.push(`    - ${object.bucket}/${object.key} (${object.size} B) via ${object.via}`);
  lines.push(`bucket objects deleted directly: ${plan.objectsDirect.length}`);
  for (const object of plan.objectsDirect) lines.push(`    - ${object.bucket}/${object.key} (${object.size} B)`);
  if (plan.target === "local") lines.push(`bucket objects not touched (production data): ${plan.objectsUntouched}`);
  for (const bucket of CLEANUP_BUCKETS) {
    const objects = buckets[bucket];
    lines.push(`bucket ${bucket}: ${objects === null || objects === undefined ? "absent" : `${objects.length} object(s)`}`);
  }
  lines.push(
    authUsers === null
      ? "Supabase Auth accounts: not checked (local target)"
      : `Supabase Auth accounts (mahira.id, read-only count, not deleted by this script): total=${authUsers.total} fixture-test-=${authUsers.fixture}`,
  );
  lines.push(`hash: ${plan.hash}`);
  return lines;
}
