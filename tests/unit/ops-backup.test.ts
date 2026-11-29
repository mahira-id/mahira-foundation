import assert from "node:assert/strict";
import path from "node:path";
import { describe, test } from "node:test";
import { isLocalClusterUri, maintenanceUri } from "../../scripts/local-db";
import { assertOutsideRepo, defaultBackupDir, isInside, objectFilePath, parseBackupArgs, utcStamp } from "../../scripts/ops/backup";
import { parseRestoreArgs } from "../../scripts/ops/restore-test";
/**
 * Backup script helpers (M4-03; DECISIONS §2.23 decision 9): the destination
 * is never inside the repository, and an object key maps to a safe Windows
 * path. Pure functions only; nothing connects.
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
  test("OBU5 db:local only touches the local cluster database", () => {
    assert.equal(isLocalClusterUri("postgresql://postgres:x@127.0.0.1:54329/mahira_test"), true);
    assert.equal(isLocalClusterUri("postgresql://postgres:x@127.0.0.1:54329/postgres"), false);
    assert.equal(isLocalClusterUri("postgresql://postgres:x@127.0.0.1:5432/mahira_test"), false);
    assert.equal(isLocalClusterUri("postgresql://postgres.qnfzzymrceoubowfknvl:x@aws-0-eu-west-1.pooler.supabase.com:54329/mahira_test"), false);
    assert.equal(isLocalClusterUri("postgresql://postgres:x@127.0.0.1:54329/mahira_test?host=db.example.com"), false);
    assert.equal(new URL(maintenanceUri("postgresql://postgres:x@127.0.0.1:54329/mahira_test")).pathname, "/postgres");
  });
});