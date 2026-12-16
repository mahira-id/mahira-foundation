import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  LOCAL_OBJECT_PREFIX,
  RECORD_ORDER,
  describePlan,
  executeRefusal,
  planCleanup,
  type CleanupCollection,
  type Inventory,
  type InventoryRecord,
} from "../../scripts/ops/cleanup-plan";
import { cleanupPreflightProblems, parseCleanupArgs } from "../../scripts/ops/cleanup";
import { preflightProblems, type PreflightFacts } from "../../scripts/ops/preflight";

/**
 * Pre-go-live cleanup plan (M4 PR-2, DECISIONS §2.23 decision 11; Owner
 * answers 6 and 13): order, kept records, the staff guard, the local
 * fixture rule, the hash and the dry-run default. Pure; nothing connects.
 */
function emptyRecords(): Record<CleanupCollection, InventoryRecord[]> {
  return Object.fromEntries(RECORD_ORDER.map((collection) => [collection, []])) as unknown as Record<CleanupCollection, InventoryRecord[]>;
}

/** The shape of the 2026-11-29 production inventory, with dummy labels. */
function prodInventory(): Inventory {
  const records = emptyRecords();
  records.publications = [
    { id: 12, label: "slug=uji-b" },
    { id: 3, label: "slug=fixture-a" },
  ];
  records["publication-slugs"] = [
    { id: 7, label: "row of 3", publication: 3 },
    { id: 9, label: "orphan row", publication: 99 },
  ];
  records["learning-resources"] = [{ id: 1, label: "toolkit" }];
  records["toolkit-files"] = [{ id: 1, label: "filename=kit.pdf", filename: "kit.pdf", object: { bucket: "publication-files", key: "toolkits/kit.pdf" } }];
  records["publication-files"] = [
    { id: 2, label: "filename=b.pdf", filename: "b.pdf", object: { bucket: "publication-files", key: "b.pdf" } },
    { id: 1, label: "filename=a.pdf", filename: "a.pdf", object: { bucket: "publication-files", key: "a.pdf" } },
  ];
  records.media = [{ id: 1, label: "filename=cover.png prefix=spike-m2", filename: "cover.png", object: { bucket: "media", key: "spike-m2/cover.png" } }];
  records.authors = [{ id: 1, label: "author" }];
  records.topics = [{ id: 4, label: "topic 4" }, { id: 2, label: "topic 2" }];
  records["publication-types"] = [{ id: 1, label: "type" }];
  records["translation-groups"] = [{ id: 5, label: "group" }];
  return {
    target: "prod",
    users: [{ id: 1, role: "admin", fixture: false }],
    records,
    versions: [
      { global: "learning-hub", id: 30, latest: true, fixture: false, createdAt: "2026-11-25T00:00:00.000Z" },
      { global: "learning-hub", id: 21, latest: false, fixture: true, createdAt: "2026-11-20T00:00:00.000Z" },
      { global: "learning-hub", id: 20, latest: false, fixture: true, createdAt: "2026-11-19T00:00:00.000Z" },
      { global: "learning-hub", id: 25, latest: false, fixture: false, createdAt: "2026-11-21T00:00:00.000Z" },
      { global: "about", id: 8, latest: true, fixture: true, createdAt: "2026-11-24T00:00:00.000Z" },
      { global: "about", id: 6, latest: false, fixture: true, createdAt: "2026-11-18T00:00:00.000Z" },
    ],
    buckets: {
      "publication-files": [
        { bucket: "publication-files", key: "toolkits/kit.pdf", size: 10 },
        { bucket: "publication-files", key: "b.pdf", size: 20 },
        { bucket: "publication-files", key: "a.pdf", size: 30 },
        { bucket: "publication-files", key: "orphan.pdf", size: 40 },
      ],
      media: [],
      "spike-m2-public": [{ bucket: "spike-m2-public", key: "spike-m2/cover.png", size: 38_000 }],
    },
    authUsers: { total: 0, fixture: 0 },
  };
}

function refusal(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  }
  return "";
}

describe("scripts/ops/cleanup-plan.ts (M4 PR-2)", () => {
  test("CPU1 prod plan: records in dependency order (ids ascending), slug rows of deleted publications go with them, only non-latest [FIXTURE] versions, every object deleted (owned via record, rest directly), Admin kept", () => {
    const plan = planCleanup(prodInventory());
    assert.equal(plan.keepAdminId, 1);
    assert.deepEqual(
      plan.steps.map((step) => `${step.collection}#${step.id}`),
      [
        "publications#3",
        "publications#12",
        "learning-resources#1",
        "toolkit-files#1",
        "publication-files#1",
        "publication-files#2",
        "media#1",
        "authors#1",
        "topics#2",
        "topics#4",
        "publication-types#1",
        "translation-groups#5",
        "publication-slugs#9",
      ],
    );
    assert.equal(plan.slugRowsWithPublications, 1);
    assert.deepEqual(plan.versions.map((version) => `${version.global}#${version.id}`), ["about#6", "learning-hub#20", "learning-hub#21"]);
    assert.deepEqual(plan.objectsWithRecords.map((object) => `${object.bucket}/${object.key} via ${object.via}`), [
      "publication-files/a.pdf via publication-files id=1",
      "publication-files/b.pdf via publication-files id=2",
      "publication-files/toolkits/kit.pdf via toolkit-files id=1",
    ]);
    assert.deepEqual(plan.objectsDirect.map((object) => `${object.bucket}/${object.key}`), ["publication-files/orphan.pdf", "spike-m2-public/spike-m2/cover.png"]);
    assert.equal(plan.objectsUntouched, 0);
  });

  test("CPU2 staff guard: no user, two users, only an Editor or a fixture Admin → refused before any plan", () => {
    for (const users of [
      [],
      [{ id: 1, role: "admin", fixture: false }, { id: 2, role: "editor", fixture: true }],
      [{ id: 1, role: "editor", fixture: false }],
      [{ id: 1, role: "admin", fixture: true }],
    ]) {
      assert.match(refusal(() => planCleanup({ ...prodInventory(), users })), /^CleanupRefused: staff guard: users=\d+ admins=\d+/, JSON.stringify(users));
    }
  });

  test("CPU3 local target: a file record outside fixture-test- is refused; direct objects only under the cleanup prefix, other bucket objects untouched", () => {
    const local = { ...prodInventory(), target: "local" as const, authUsers: null };
    assert.match(refusal(() => planCleanup(local)), /^CleanupRefused: local target: toolkit-files id=1 is not a fixture-test- file/);
    const records = emptyRecords();
    records["publication-files"] = [
      { id: 1, label: "x", filename: `${LOCAL_OBJECT_PREFIX}a.pdf`, object: { bucket: "publication-files", key: `${LOCAL_OBJECT_PREFIX}a.pdf` } },
    ];
    const plan = planCleanup({
      ...local,
      records,
      buckets: {
        "publication-files": [
          { bucket: "publication-files", key: `${LOCAL_OBJECT_PREFIX}a.pdf`, size: 1 },
          { bucket: "publication-files", key: `${LOCAL_OBJECT_PREFIX}orphan.pdf`, size: 2 },
          { bucket: "publication-files", key: "fixture-test-downloads-prod-owned.pdf", size: 3 },
          { bucket: "publication-files", key: "real-report.pdf", size: 4 },
        ],
        media: null,
        "spike-m2-public": [{ bucket: "spike-m2-public", key: "spike-m2/cover.png", size: 5 }],
      },
    });
    assert.deepEqual(plan.objectsWithRecords.map((object) => object.key), [`${LOCAL_OBJECT_PREFIX}a.pdf`]);
    assert.deepEqual(plan.objectsDirect.map((object) => object.key), [`${LOCAL_OBJECT_PREFIX}orphan.pdf`]);
    assert.equal(plan.objectsUntouched, 3);
  });

  test("CPU4 hash: the same for the same content in any order; any change in records, versions or objects changes it; executeRefusal needs the exact 64-hex hash", () => {
    const base = planCleanup(prodInventory()).hash;
    assert.match(base, /^[0-9a-f]{64}$/);
    const shuffled = prodInventory();
    shuffled.records.publications.reverse();
    shuffled.versions.reverse();
    shuffled.buckets["publication-files"]?.reverse();
    assert.equal(planCleanup(shuffled).hash, base, "order of the inventory does not matter");
    const changes: Array<(inventory: Inventory) => void> = [
      (inventory) => inventory.records.topics.push({ id: 9, label: "new topic" }),
      (inventory) => {
        (inventory.records.authors[0] as InventoryRecord).label = "renamed";
      },
      (inventory) => inventory.versions.push({ global: "about", id: 2, latest: false, fixture: true, createdAt: "x" }),
      (inventory) => inventory.buckets["spike-m2-public"]?.push({ bucket: "spike-m2-public", key: "another.png", size: 1 }),
      (inventory) => {
        (inventory.buckets["publication-files"]?.[3] as { size: number }).size = 41;
      },
      (inventory) => {
        (inventory.users[0] as { id: number }).id = 2;
      },
    ];
    for (const [index, change] of changes.entries()) {
      const inventory = prodInventory();
      change(inventory);
      assert.notEqual(planCleanup(inventory).hash, base, `change #${index}`);
    }
    const plan = planCleanup(prodInventory());
    assert.equal(executeRefusal(plan, plan.hash), null);
    for (const expected of [undefined, "", "000", plan.hash.toUpperCase(), `${plan.hash}0`]) {
      assert.match(executeRefusal(plan, expected) ?? "", /64-character hash/, JSON.stringify(expected));
    }
    assert.match(executeRefusal(plan, "0".repeat(64)) ?? "", /plan changed/);
  });

  test("CPU5 arguments: dry run is the default, --target is required, --execute needs --expect; the dry-run list names the Admin by id only and ends with the hash", () => {
    assert.deepEqual(parseCleanupArgs(["--target", "prod"]), { target: "prod", execute: false, expect: undefined });
    assert.deepEqual(parseCleanupArgs(["--target", "local"]).execute, false);
    assert.deepEqual(parseCleanupArgs(["--target", "prod", "--execute", "--expect", "a".repeat(64)]), { target: "prod", execute: true, expect: "a".repeat(64) });
    for (const [argv, pattern] of [
      [[], /--target prod or --target local is required/],
      [["--target", "staging"], /--target prod or --target local is required/],
      [["--target", "prod", "--execute"], /--execute needs --expect/],
      [["--target", "prod", "--execute", "--expect"], /--execute needs --expect/],
      [["--target", "prod", "--expect", "abc"], /--expect only goes with --execute/],
      [["--target", "prod", "--force"], /Unknown option --force/],
    ] as Array<[string[], RegExp]>) {
      assert.throws(() => parseCleanupArgs(argv), pattern, argv.join(" "));
    }
    const inventory = prodInventory();
    const lines = describePlan(planCleanup(inventory), inventory.authUsers, inventory.buckets);
    assert.equal(lines.some((line) => line.startsWith("Admin id=1, dipertahankan")), true);
    assert.equal(lines.at(-1), `hash: ${planCleanup(inventory).hash}`);
    assert.equal(lines.some((line) => line.includes("@")), false, "no email in the list");
    assert.equal(lines.includes("bucket media: 0 object(s)"), true);
  });
  test("CPU6 preflight staff guard: two users, both Admin (Production since 2026-12-16, DECISIONS §2.28); the cleanup ignores only that line and keeps its own one-Admin guard", () => {
    const facts = (users: number, admins: number, extra: Partial<PreflightFacts> = {}): PreflightFacts => ({
      connections: {},
      readOnly: true,
      users,
      admins,
      aboutFixture: false,
      learningHubFixture: false,
      ...extra,
    });
    assert.deepEqual(preflightProblems(facts(2, 2)), []);
    for (const [users, admins] of [[1, 1], [2, 1], [3, 3], [3, 2]]) {
      assert.deepEqual(preflightProblems(facts(users, admins)), [`staff guard: users=${users} admins=${admins} (expected 2 and 2)`], `users=${users} admins=${admins}`);
    }
    assert.deepEqual(cleanupPreflightProblems(facts(1, 1)), [], "the local test database (one Admin) is not blocked by the preflight guard");
    assert.deepEqual(cleanupPreflightProblems(facts(1, 1, { readOnly: false, aboutFixture: true })), ["the session is not read-only", "the published About holds [FIXTURE] text"]);
    const twoAdmins = [
      { id: 1, role: "admin", fixture: false },
      { id: 2, role: "admin", fixture: false },
    ];
    assert.match(refusal(() => planCleanup({ ...prodInventory(), users: twoAdmins })), /^CleanupRefused: staff guard: users=2 admins=2 \(expected exactly one non-fixture Admin\)/, "Production with two Admins is still refused by the plan");
  });
});
