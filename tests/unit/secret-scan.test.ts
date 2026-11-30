import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
/**
 * scripts/secret-scan.mjs (M4 PR-2, Owner "secret-scan setuju", DECISIONS
 * §2.24): besides `.env.local` it reads `.env.prod-ops` and `.env.local-db`
 * when they exist, prints key names and paths only, exits 1 on a match, and
 * does not fail when the optional files are missing. The script runs as a
 * child process against a temp folder (SECRET_SCAN_ROOT) with dummy values.
 */
const SCRIPT = path.resolve("scripts", "secret-scan.mjs");
const roots: string[] = [];
function setup(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "mahira-secret-scan-"));
  roots.push(root);
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(root, name), text);
  return root;
}
function scan(root: string, content: string): { code: number | null; out: string } {
  const target = path.join(root, "scanned.txt");
  writeFileSync(target, content);
  const result = spawnSync(process.execPath, [SCRIPT, target], { env: { ...process.env, SECRET_SCAN_ROOT: root }, encoding: "utf8" });
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
}
const LOCAL_VALUE = "dummy-local-value-0001";
const OPS_VALUE = "dummy-ops-secret-0002";
const DB_PASSWORD = "dummy-db-password-0003";
const OPS_URI = `postgresql://postgres.exampleref:${DB_PASSWORD}@db.example.invalid:5432/postgres`;
const LOCAL_DB_URI = "postgresql://postgres:dummy-local-db-pass-0004@127.0.0.1:54329/mahira_test";
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});
describe("scripts/secret-scan.mjs (SSU)", () => {
  test("SSU1 a value from .env.prod-ops in a scanned file is caught; key and path are printed, never the value", () => {
    const root = setup({
      ".env.local": `APP_KEY="${LOCAL_VALUE}"\n`,
      ".env.prod-ops": `OPS_S3_SECRET_ACCESS_KEY="${OPS_VALUE}"\n`,
    });
    const result = scan(root, `leaked: ${OPS_VALUE}\n`);
    assert.equal(result.code, 1);
    assert.match(result.out, /FOUND OPS_S3_SECRET_ACCESS_KEY in scanned\.txt/);
    assert.equal(result.out.includes(OPS_VALUE), false);
  });
  test("SSU2 the password of a connection string in .env.prod-ops or the URI in .env.local-db is caught", () => {
    const root = setup({
      ".env.local": `APP_KEY="${LOCAL_VALUE}"\n`,
      ".env.prod-ops": `OPS_CMS_DATABASE_URI="${OPS_URI}"\n`,
      ".env.local-db": `LOCAL_DB_URI=${LOCAL_DB_URI}\n`,
    });
    const password = scan(root, `password ${DB_PASSWORD} here\n`);
    assert.equal(password.code, 1);
    assert.match(password.out, /FOUND OPS_CMS_DATABASE_URI\(password\) in scanned\.txt/);
    assert.equal(password.out.includes(DB_PASSWORD), false);
    const local = scan(root, `uri ${LOCAL_DB_URI}\n`);
    assert.equal(local.code, 1);
    assert.match(local.out, /FOUND LOCAL_DB_URI in scanned\.txt/);
  });
  test("SSU3 .env.local is still scanned, a clean file passes, and missing optional files do not fail", () => {
    const root = setup({ ".env.local": `APP_KEY="${LOCAL_VALUE}"\n` });
    const clean = scan(root, "nothing secret here\n");
    assert.equal(clean.code, 0);
    assert.match(clean.out, /secret-scan: clean \(1 files\)/);
    const leaked = scan(root, `${LOCAL_VALUE}\n`);
    assert.equal(leaked.code, 1);
    assert.match(leaked.out, /FOUND APP_KEY in scanned\.txt/);
  });
});
