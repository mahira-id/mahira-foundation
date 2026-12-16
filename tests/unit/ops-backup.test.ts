import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { isLocalClusterUri, maintenanceUri } from "../../scripts/local-db";
import {
  BACKUP_BUCKETS,
  REQUIRED_BUCKETS,
  assertOutsideRepo,
  defaultBackupDir,
  isInside,
  missingBucketProblems,
  objectFilePath,
  parseBackupArgs,
  utcStamp,
} from "../../scripts/ops/backup";
import { cvObjectKey, cvRecordsWithoutObject, parseRestoreArgs, verifyBackupObjects } from "../../scripts/ops/restore-test";
/**
 * Backup script helpers (M4-03; DECISIONS §2.23 decision 9): the destination
 * is never inside the repository, and an object key maps to a safe Windows
 * path. Since M8-03 (Owner answer 5, DECISIONS §2.27) the bucket
 * `applications` (Join CVs) is copied and the restore test verifies it
 * (OBU6, OBU7; OBU7 writes one fixture file into a temp folder). Nothing connects.
 */
const REPO = path.resolve("C:/work/mahira-foundation");
describe("backup helpers (OBU)", () => {
  test("OBU1 a destination inside the repository is refused, one outside is accepted", () => {
    assert.throws(() => assertOutsideRepo(path.join(REPO, "backups", "x"), REPO), /inside the repository/);
    assert.throws(() => assertOutsideRepo(REPO, REPO), /inside the repository/);
    assert.throws(() => assertOutsideRepo(path.join(REPO, "..", "mahira-foundation", "dump"), REPO), /inside the repository/);
    assert.doesNotThrow(() => assertOutsideRepo(path.resolve("C:/work/mahira-foundation-backups/x"), REPO));
    assert.doesNotThrow(() => assertOutsideRepo(path.resolve("C:/Users/x/mahira-backups/20261129T000000Z"), REPO));
    assert.equal(isInside(path.join(REPO, "a"), REPO), true);
    assert.equal(isInside(path.resolve("C:/work/other"), REPO), false);
  });
  test("OBU2 an object key becomes a safe path below objects/<bucket>", () => {
    const sep = path.sep;
    assert.equal(objectFilePath("media", "cover.png"), ["objects", "media", "cover.png"].join(sep));
    assert.equal(objectFilePath("publication-files", "toolkits/a b.pdf"), ["objects", "publication-files", "toolkits", "a b.pdf"].join(sep));
    const hostile = objectFilePath("media", 'a<b>:"|?*\\c.pdf');
    assert.equal(/[<>:"|?*]/.test(hostile.slice("objects/media/".length)), false);
    assert.equal(objectFilePath("media", "../../escape.png").split(sep).includes(".."), false);
    assert.equal(objectFilePath("media", "dir/./x").split(sep).includes("."), false);
    assert.equal(objectFilePath("media", "end. ").endsWith(" "), false);
    assert.equal(objectFilePath("media", "end.").endsWith("."), false);
    assert.notEqual(objectFilePath("media", "a%3Ab"), objectFilePath("media", "a:b"));
  });
  test("OBU3 default folder and arguments", () => {
    assert.equal(utcStamp(new Date("2026-11-29T11:45:00.123Z")), "20261129T114500Z");
    assert.equal(defaultBackupDir(new Date("2026-11-29T11:45:00Z"), "C:/Users/x"), path.join("C:/Users/x", "mahira-backups", "20261129T114500Z"));
    assert.deepEqual(parseBackupArgs([]), { dest: null });
    assert.deepEqual(parseBackupArgs(["--dest", "D:/b"]), { dest: "D:/b" });
    assert.throws(() => parseBackupArgs(["--dest"]), /needs a folder/);
    assert.throws(() => parseBackupArgs(["--force"]), /Unknown option/);
  });
  test("OBU4 restore arguments", () => {
    assert.deepEqual(parseRestoreArgs(["--from", "D:/b"]), { from: "D:/b", evidence: null, skipBuild: false, keep: false });
    assert.deepEqual(parseRestoreArgs(["--from", "D:/b", "--evidence", "e.md", "--skip-build", "--keep"]), { from: "D:/b", evidence: "e.md", skipBuild: true, keep: true });
    assert.throws(() => parseRestoreArgs([]), /--from/);
    assert.throws(() => parseRestoreArgs(["--from", "D:/b", "--drop"]), /Unknown option/);
  });
  test("OBU6 the backup copies the bucket applications (Join CVs) and fails when a required bucket is missing", () => {
    assert.deepEqual([...REQUIRED_BUCKETS], ["media", "publication-files", "applications"]);
    for (const bucket of REQUIRED_BUCKETS) assert.ok((BACKUP_BUCKETS as readonly string[]).includes(bucket), `${bucket} is copied`);
    assert.deepEqual(missingBucketProblems({ media: 1, "publication-files": 2, applications: 0, "spike-m2-public": null }), []);
    assert.deepEqual(missingBucketProblems({ media: 1, "publication-files": 2, applications: null, "spike-m2-public": null }), [
      "bucket applications not found; its objects are not in this backup",
    ]);
    assert.equal(missingBucketProblems({ media: 1, "publication-files": 2 }).length, 1);
  });
  test("OBU7 the restore test verifies the applications copy: bucket present, SHA-256 per object, counts, and a file for every CV record", () => {
    const from = mkdtempSync(path.join(tmpdir(), "mahira-obu7-"));
    try {
      const cv = Buffer.from("%PDF-1.4 fixture-test-obu7 cv");
      const relative = objectFilePath("applications", "fixture-test-obu7-cv.pdf");
      mkdirSync(path.dirname(path.join(from, relative)), { recursive: true });
      writeFileSync(path.join(from, relative), cv);
      const entry = { bucket: "applications", key: "fixture-test-obu7-cv.pdf", size: cv.length, sha256: createHash("sha256").update(cv).digest("hex"), file: relative.split(path.sep).join("/") };
      const set = { buckets: { media: 0, "publication-files": 0, applications: 1, "spike-m2-public": null }, objects: [entry] };
      assert.deepEqual(verifyBackupObjects(set, from), { failures: [], verified: { applications: 1 } });
      assert.equal(cvRecordsWithoutObject(set, [cvObjectKey("", "fixture-test-obu7-cv.pdf")]), 0);
      assert.equal(cvRecordsWithoutObject(set, [cvObjectKey(null, "fixture-test-obu7-cv.pdf"), "fixture-test-obu7-other.pdf"]), 1);
      assert.equal(cvObjectKey("cvs", "a.pdf"), "cvs/a.pdf");
      const withoutBucket = { buckets: { media: 0, "publication-files": 0 }, objects: [] };
      assert.deepEqual(verifyBackupObjects(withoutBucket, from).failures, ["bucket applications is not copied in this backup set"]);
      assert.deepEqual(verifyBackupObjects({ ...set, objects: [] }, from).failures, ["bucket applications: the manifest lists 0 objects instead of 1"]);
      writeFileSync(path.join(from, relative), Buffer.concat([cv, Buffer.from("x")]));
      assert.deepEqual(verifyBackupObjects(set, from), { failures: ["object applications#1 missing or SHA-256 differs"], verified: {} });
      rmSync(path.join(from, relative));
      assert.deepEqual(verifyBackupObjects(set, from).failures, ["object applications#1 missing or SHA-256 differs"]);
    } finally {
      rmSync(from, { recursive: true, force: true });
    }
  });
  test("OBU5 db:local only touches the local cluster database", () => {
    assert.equal(isLocalClusterUri("postgresql://postgres:x@127.0.0.1:54329/mahira_test"), true);
    assert.equal(isLocalClusterUri("postgresql://postgres:x@127.0.0.1:54329/postgres"), false);
    assert.equal(isLocalClusterUri("postgresql://postgres:x@127.0.0.1:5432/mahira_test"), false);
    assert.equal(isLocalClusterUri("postgresql://postgres.qnfzzymrceoubowfknvl:x@aws-0-eu-west-1.pooler.supabase.com:54329/mahira_test"), false);
    assert.equal(isLocalClusterUri("postgresql://postgres:x@127.0.0.1:54329/mahira_test?host=db.example.com"), false);
    assert.equal(new URL(maintenanceUri("postgresql://postgres:x@127.0.0.1:54329/mahira_test")).pathname, "/postgres");
  });
});