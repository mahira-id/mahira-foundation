import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { Payload } from "payload";

import { readCmsEnv } from "../../payload/env";
import { FILES_BUCKET, MEDIA_BUCKET, storageClientConfig } from "../../payload/storage";
import { runCommand } from "../../scripts/lib/processes";
import { makePoolReadOnly } from "../../scripts/ops/env";
import { LOCAL_OBJECT_PREFIX } from "../../scripts/ops/cleanup-plan";
import { areaLabel, areaPrefix, assertOwnerIntact, cleanupArea, createGroup, formatCounts, hookNote } from "../helpers/fixtures";
import { assertCleanPublishedGlobal, diffGlobal, restoreGlobal, snapshotGlobal, type GlobalSnapshot } from "../helpers/global-state";
import { closeTestPayload, getTestPayload } from "../helpers/payload";
import { fixturePdf } from "../helpers/pdf";

/**
 * Pre-go-live cleanup script against the local test database (M4 PR-2,
 * DECISIONS §2.23 decision 11; Owner answers 6 and 13). Runs the real
 * script (`scripts/ops/cleanup.ts --target local`) as a child process:
 *   CL1 the dry run lists every seeded record, the old [FIXTURE] version and
 *       the objects, changes nothing, and prints a hash;
 *   CL2 `--execute --expect` with a wrong hash is refused before any write;
 *   CL3 `--execute --expect <hash>` deletes them, keeps the Admin and both
 *       globals (published and latest versions), and verifies;
 *   CL4 a pool made read-only the way the dry run does it refuses a write
 *       (Postgres read-only transaction).
 * The local target deletes every record of the local test database except
 * the Admin and the globals, so this area runs right before db-invariants;
 * run `bun run db:local prepare` before the next full run. Storage writes
 * go to the APP project's buckets with the local key pair and only under
 * `fixture-test-cleanup-` (the script refuses other local objects). The
 * globals are snapshotted first and restored afterwards (diffGlobal = []).
 */
const AREA = "cleanup";
const PREFIX = areaPrefix(AREA);
const LABEL = areaLabel(AREA);
/** A 1×1 PNG. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const ORPHAN_KEY = `${LOCAL_OBJECT_PREFIX}orphan.pdf`;

describe("pre-go-live cleanup script, local target (M4 PR-2)", () => {
  let payload: Payload | undefined;
  let s3: S3Client | undefined;
  const snapshots = new Map<"about" | "learning-hub", GlobalSnapshot>();
  const seeded = new Map<string, { collection: string; id: number }>();
  const objects: Array<{ bucket: string; key: string }> = [];
  let hash = "";

  const p = () => {
    if (!payload) throw new Error("Payload not initialised (before hook failed)");
    return payload;
  };
  const storage = () => {
    if (!s3) throw new Error("S3 client not initialised (before hook failed)");
    return s3;
  };

  async function script(...args: string[]): Promise<{ code: number; output: string }> {
    const env: Record<string, string | undefined> = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    return runCommand(process.execPath, ["--import", "tsx", "scripts/ops/cleanup.ts", "--target", "local", ...args], { env, echo: false });
  }

  async function exists(bucket: string, key: string): Promise<boolean> {
    try {
      await storage().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch (error) {
      const name = (error as { name?: string }).name;
      if (name === "NotFound" || name === "NoSuchKey") return false;
      throw error;
    }
  }

  async function count(collection: string): Promise<number> {
    return (await p().count({ collection: collection as never, overrideAccess: true })).totalDocs;
  }

  async function counts(): Promise<string> {
    const names = ["publications", "learning-resources", "toolkit-files", "publication-files", "media", "authors", "topics", "publication-types", "translation-groups", "publication-slugs", "users"];
    const values = await Promise.all(names.map(async (name) => `${name}=${await count(name)}`));
    const versions = await p().findGlobalVersions({ slug: "learning-hub", depth: 0, pagination: false, overrideAccess: true });
    return `${values.join(" ")} lh-versions=${versions.totalDocs}`;
  }

  before(async (t) => {
    payload = await getTestPayload();
    const cms = readCmsEnv();
    if (!cms) throw new Error("CMS env missing");
    s3 = new S3Client(storageClientConfig(cms));
    hookNote(t, `cleanup at start removed ${formatCounts(await cleanupArea(payload, AREA))}`);
    await assertOwnerIntact(payload);
    for (const slug of ["about", "learning-hub"] as const) {
      const snapshot = await snapshotGlobal(payload, slug);
      assertCleanPublishedGlobal(snapshot, slug);
      snapshots.set(slug, snapshot);
    }

    // One record of each kind; the publication and the toolkit are live, so
    // the order of the deletes matters for Payload's hooks.
    const term = async (collection: "topics" | "publication-types", name: string) => {
      const doc = await p().create({ collection, data: { name: `${LABEL}${name}`, slug: `${PREFIX}${name}` }, locale: "id", overrideAccess: true });
      await p().update({ collection, id: doc.id, data: { name: `${LABEL}${name} en` }, locale: "en", overrideAccess: true });
      seeded.set(name, { collection, id: doc.id });
      return doc.id;
    };
    const topic = await term("topics", "topic");
    const type = await term("publication-types", "type");
    const author = await p().create({ collection: "authors", data: { displayName: `${LABEL}author`, slug: `${PREFIX}author` }, overrideAccess: true });
    seeded.set("author", { collection: "authors", id: author.id });
    const pdf = fixturePdf("cleanup file");
    const file = await p().create({
      collection: "publication-files",
      // `status` is a system field (setFileStatus sets `ready` on create).
      data: { label: `${LABEL}file`, kind: "full_document", language: "id", accessLevel: "public", status: "pending" },
      file: { data: pdf, mimetype: "application/pdf", name: `${PREFIX}file.pdf`, size: pdf.length },
      depth: 0,
      overrideAccess: true,
    });
    seeded.set("file", { collection: "publication-files", id: file.id });
    objects.push({ bucket: FILES_BUCKET, key: `${PREFIX}file.pdf` });
    const group = await createGroup(p(), AREA, "group");
    seeded.set("group", { collection: "translation-groups", id: group });
    const publication = await p().create({
      collection: "publications",
      data: {
        title: `${LABEL}publication`,
        slug: `${PREFIX}publication`,
        locale: "id",
        translationGroup: group,
        summary: `${LABEL}summary`,
        publicationType: type,
        topics: [topic],
        authors: [author.id],
        accessLevel: "public",
        files: [file.id],
        _status: "published",
      },
      depth: 0,
      overrideAccess: true,
    });
    seeded.set("publication", { collection: "publications", id: publication.id });
    const kitPdf = fixturePdf("cleanup toolkit");
    const kit = await p().create({
      collection: "toolkit-files",
      data: { label: `${LABEL}kit`, language: "id", status: "ready" },
      file: { data: kitPdf, mimetype: "application/pdf", name: `${PREFIX}kit.pdf`, size: kitPdf.length },
      locale: "id",
      depth: 0,
      overrideAccess: true,
    });
    seeded.set("kit", { collection: "toolkit-files", id: kit.id });
    objects.push({ bucket: FILES_BUCKET, key: `toolkits/${PREFIX}kit.pdf` });
    const resource = await p().create({
      collection: "learning-resources",
      data: {
        type: "toolkit",
        materialLanguage: "id",
        topic,
        title: `${LABEL}toolkit`,
        summary: `${LABEL}toolkit summary`,
        slug: `${PREFIX}toolkit`,
        files: [kit.id],
        sections: [{ label: `${LABEL}section` }],
        _status: "published",
      } as never,
      locale: "id",
      depth: 0,
      overrideAccess: true,
    });
    seeded.set("resource", { collection: "learning-resources", id: resource.id });
    for (const name of ["cover", "cover-missing"]) {
      const media = await p().create({
        collection: "media",
        data: { alt: `${LABEL}${name}` },
        file: { data: PNG, mimetype: "image/png", name: `${PREFIX}${name}.png`, size: PNG.length },
        depth: 0,
        overrideAccess: true,
      });
      seeded.set(name, { collection: "media", id: media.id });
      objects.push({ bucket: MEDIA_BUCKET, key: `${PREFIX}${name}.png` });
    }
    // A media record whose object is already gone: the storage plugin's delete must still succeed.
    await storage().send(new DeleteObjectCommand({ Bucket: MEDIA_BUCKET, Key: `${PREFIX}cover-missing.png` }));
    await storage().send(new PutObjectCommand({ Bucket: FILES_BUCKET, Key: ORPHAN_KEY, Body: fixturePdf("cleanup orphan"), ContentType: "application/pdf" }));
    objects.push({ bucket: FILES_BUCKET, key: ORPHAN_KEY });
    // An old Learning Hub version with fixture text (two drafts: the first becomes non-latest).
    await p().updateGlobal({ slug: "learning-hub", data: { hero: { title: `${LABEL}old version` } } as never, draft: true, locale: "id", overrideAccess: true });
    await p().updateGlobal({ slug: "learning-hub", data: { hero: { title: "Cleanup check latest draft" } } as never, draft: true, locale: "id", overrideAccess: true });
  });

  after(async (t) => {
    try {
      if (payload) {
        await makePoolReadOnly(payload, false);
        hookNote(t, `cleanup at end removed ${formatCounts(await cleanupArea(payload, AREA))}`);
        const media = await payload.find({ collection: "media", where: { filename: { like: PREFIX } }, depth: 0, pagination: false, overrideAccess: true });
        for (const doc of media.docs) await payload.delete({ collection: "media", id: doc.id, overrideAccess: true });
        for (const object of objects) await s3?.send(new DeleteObjectCommand({ Bucket: object.bucket, Key: object.key }));
        for (const [slug, snapshot] of snapshots) {
          await restoreGlobal(payload, slug, snapshot);
          assert.deepEqual(diffGlobal(snapshot, await snapshotGlobal(payload, slug)), [], `${slug} restored`);
        }
        await assertOwnerIntact(payload);
      }
    } finally {
      s3?.destroy();
      await closeTestPayload(payload);
    }
  });

  test("CL1 dry run: lists every seeded record, the old [FIXTURE] version and the objects; read-only, nothing changes; prints a hash", async (t) => {
    const before = await counts();
    const run = await script();
    assert.equal(run.code, 0, `dry run exit ${run.code}`);
    const output = run.output;
    for (const [name, { collection, id }] of seeded) {
      assert.equal(output.includes(`- ${collection} id=${id} `), true, `${name} listed`);
    }
    assert.match(output, /Admin id=\d+, dipertahankan/);
    assert.match(output, /- learning-hub version id=\d+ /, "the old fixture version is listed");
    assert.equal(output.includes(`${FILES_BUCKET}/${ORPHAN_KEY}`), true, "the orphan object is listed for a direct delete");
    assert.equal(output.includes(`${FILES_BUCKET}/${PREFIX}file.pdf`), true, "the file object is listed with its record");
    assert.match(output, /read-only=true/);
    assert.match(output, /dry run: nothing deleted/);
    assert.equal(output.includes("@"), false, "no email in the output");
    hash = /^hash: ([0-9a-f]{64})$/m.exec(output)?.[1] ?? "";
    assert.match(hash, /^[0-9a-f]{64}$/, "hash line");
    assert.equal(await counts(), before, "the dry run changed nothing");
    assert.equal(await exists(FILES_BUCKET, ORPHAN_KEY), true, "the orphan object is still there");
    t.diagnostic(`dry run: ${before}`);
  });

  test("CL2 --execute with a wrong or malformed hash: refused before any write", async () => {
    const before = await counts();
    for (const expected of ["0".repeat(64), "000"]) {
      const run = await script("--execute", "--expect", expected);
      assert.equal(run.code, 1, `--expect ${expected}: exit ${run.code}`);
      assert.match(run.output, /refused: .*Nothing deleted\./, `--expect ${expected}`);
    }
    assert.equal(await counts(), before, "nothing changed");
  });

  test("CL3 --execute --expect <hash>: seeded records, the old version and the objects are gone; the Admin and both globals stay; the script verifies", async (t) => {
    assert.match(hash, /^[0-9a-f]{64}$/, "CL1 produced a hash");
    const run = await script("--execute", "--expect", hash);
    t.diagnostic(run.output.split(/\r?\n/).filter((line) => line.startsWith("[cleanup] after") || line.startsWith("[cleanup] verify")).join(" | "));
    assert.equal(run.code, 0, `execute exit ${run.code}`);
    assert.match(run.output, /\[cleanup\] verify: PASS/);
    for (const [name, { collection, id }] of seeded) {
      const found = await p().find({ collection: collection as never, where: { id: { equals: id } }, depth: 0, overrideAccess: true });
      assert.equal(found.totalDocs, 0, `${name} deleted`);
    }
    for (const object of objects) assert.equal(await exists(object.bucket, object.key), false, `${object.bucket}/${object.key} deleted`);
    await assertOwnerIntact(p());
    const versions = await p().findGlobalVersions({ slug: "learning-hub", depth: 0, pagination: false, locale: "all", overrideAccess: true });
    assert.equal(versions.docs.some((doc) => JSON.stringify(doc.version).includes(`${LABEL}old version`)), false, "old fixture version deleted");
    assert.equal(versions.docs.some((doc) => doc.latest === true), true, "the latest version is kept");
    for (const slug of ["about", "learning-hub"] as const) {
      assert.ok(await p().findGlobal({ slug, depth: 0, overrideAccess: true }), `${slug} global kept`);
    }
  });

  test("CL4 a pool made read-only like the dry run refuses a write (Postgres read-only transaction)", async () => {
    await makePoolReadOnly(p());
    try {
      await assert.rejects(
        p().create({ collection: "topics", data: { name: `${LABEL}read-only`, slug: `${PREFIX}read-only` }, locale: "id", overrideAccess: true }),
        (error: unknown) => {
          const texts = [error, (error as { cause?: unknown }).cause].map((value) => (value instanceof Error ? value.message : String(value)));
          assert.equal(texts.some((value) => /read-only transaction/.test(value)), true, `read-only error expected, got: ${texts.join(" | ").slice(0, 200)}`);
          return true;
        },
      );
    } finally {
      await makePoolReadOnly(p(), false);
    }
    assert.equal(await count("topics"), 0, "nothing written");
  });
});
