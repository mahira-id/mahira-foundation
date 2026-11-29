import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

import { applyRefusal } from "../../scripts/ops/migrate";
import { APP_REF, CMS_REF, OPS_ENV_NAMES, cmsEnvFromOps, readOpsEnv, validateOpsEnv } from "../../scripts/ops/env";

/**
 * Production ops environment (M4 PR-2, DECISIONS §2.23 decision 9; Owner
 * answer 4): `.env.prod-ops` is parsed without touching process.env, every
 * URI must belong to its own production project, and the CMS variables
 * get a per-run PAYLOAD_SECRET. Plus the migration apply guard. Dummy
 * values; nothing connects.
 */
const PASSWORD = "unit-test-dummy-password-1234";
const KEY_SECRET = "unit-test-dummy-s3-secret-5678";
const VALID = {
  OPS_CMS_DATABASE_URI: `postgresql://postgres.${CMS_REF}:${PASSWORD}@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`,
  OPS_APP_DATABASE_URI: `postgresql://postgres.${APP_REF}:${PASSWORD}@aws-1-eu-central-1.pooler.supabase.com:5432/postgres`,
  OPS_APP_SUPABASE_URL: `https://${APP_REF}.supabase.co`,
  OPS_S3_ACCESS_KEY_ID: "unit-test-dummy-key-id",
  OPS_S3_SECRET_ACCESS_KEY: KEY_SECRET,
};

function thrown(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return "";
}

function assertNoValue(message: string, label: string): void {
  assert.equal(message.includes(PASSWORD) || message.includes(KEY_SECRET) || message.includes("pooler"), false, `${label}: no value in the message`);
}

describe("scripts/ops/env.ts and the migrate guard (M4 PR-2)", () => {
  test("OEU1 validateOpsEnv: the valid set passes; missing, swapped, foreign, local, sslmode/host overrides and a non-https APP URL are refused naming variables only", () => {
    assert.deepEqual(validateOpsEnv(VALID), VALID);
    assert.deepEqual(validateOpsEnv({ ...VALID, OPS_CMS_DATABASE_URI: `postgresql://postgres:${PASSWORD}@db.${CMS_REF}.supabase.co:5432/postgres` }).OPS_S3_ACCESS_KEY_ID, VALID.OPS_S3_ACCESS_KEY_ID, "direct host");
    for (const name of OPS_ENV_NAMES) {
      const message = thrown(() => validateOpsEnv({ ...VALID, [name]: "" }));
      assert.match(message, new RegExp(`is missing: ${name}\\.`), name);
      assertNoValue(message, name);
    }
    const cases: Array<[string, Record<string, string>, RegExp]> = [
      ["swapped URIs", { OPS_CMS_DATABASE_URI: VALID.OPS_APP_DATABASE_URI, OPS_APP_DATABASE_URI: VALID.OPS_CMS_DATABASE_URI }, /OPS_CMS_DATABASE_URI does not point at its production project/],
      ["foreign project", { OPS_CMS_DATABASE_URI: `postgresql://postgres.abcdefghijklmnopqrst:${PASSWORD}@aws-0-eu-west-1.pooler.supabase.com:5432/postgres` }, /OPS_CMS_DATABASE_URI does not point/],
      ["local database", { OPS_APP_DATABASE_URI: `postgresql://postgres.${APP_REF}:${PASSWORD}@127.0.0.1:5432/postgres` }, /OPS_APP_DATABASE_URI does not point/],
      ["sslmode", { OPS_CMS_DATABASE_URI: `${VALID.OPS_CMS_DATABASE_URI}?sslmode=require` }, /must not set sslmode, host or hostaddr/],
      ["host override", { OPS_APP_DATABASE_URI: `${VALID.OPS_APP_DATABASE_URI}?host=10.0.0.5` }, /must not set sslmode, host or hostaddr/],
      ["http APP URL", { OPS_APP_SUPABASE_URL: `http://${APP_REF}.supabase.co` }, /OPS_APP_SUPABASE_URL is not https/],
      ["CMS project as APP URL", { OPS_APP_SUPABASE_URL: `https://${CMS_REF}.supabase.co` }, /OPS_APP_SUPABASE_URL is not https/],
    ];
    for (const [label, change, pattern] of cases) {
      const message = thrown(() => validateOpsEnv({ ...VALID, ...change }));
      assert.match(message, pattern, label);
      assertNoValue(message, label);
    }
  });

  test("OEU2 readOpsEnv: parses the file without touching process.env; refuses with VERCEL_ENV set or without the file", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "mahira-ops-env-"));
    const file = path.join(dir, ".env.prod-ops");
    const savedVercel = process.env.VERCEL_ENV;
    try {
      writeFileSync(file, Object.entries(VALID).map(([name, value]) => `${name}=${value}`).join("\n"));
      delete process.env.VERCEL_ENV;
      for (const name of OPS_ENV_NAMES) delete process.env[name];
      assert.deepEqual(readOpsEnv(file), VALID);
      for (const name of OPS_ENV_NAMES) assert.equal(process.env[name], undefined, `${name} stays out of process.env`);
      process.env.VERCEL_ENV = "production";
      assert.match(thrown(() => readOpsEnv(file)), /VERCEL_ENV is set/);
      delete process.env.VERCEL_ENV;
      assert.match(thrown(() => readOpsEnv(path.join(dir, "missing"))), /\.env\.prod-ops not found/);
    } finally {
      if (savedVercel === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = savedVercel;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("OEU3 cmsEnvFromOps maps to the five CMS names with a fresh random PAYLOAD_SECRET; applyRefusal: dev-push rows, nothing pending or a different list refuse", () => {
    const first = cmsEnvFromOps(VALID);
    const second = cmsEnvFromOps(VALID);
    assert.deepEqual(Object.keys(first).sort(), ["APP_SUPABASE_S3_ACCESS_KEY_ID", "APP_SUPABASE_S3_SECRET_ACCESS_KEY", "APP_SUPABASE_URL", "CMS_SUPABASE_DATABASE_URI", "PAYLOAD_SECRET"]);
    assert.equal(first.CMS_SUPABASE_DATABASE_URI, VALID.OPS_CMS_DATABASE_URI);
    assert.equal(first.APP_SUPABASE_S3_SECRET_ACCESS_KEY, KEY_SECRET);
    assert.notEqual(first.PAYLOAD_SECRET, second.PAYLOAD_SECRET, "a new secret per run");
    assert.equal((first.PAYLOAD_SECRET ?? "").length >= 40, true, "32 random bytes");

    const pending = ["20261129_120000_m4_media_prefix"];
    assert.equal(applyRefusal({ pending, devPush: 0 }, pending), null);
    assert.match(applyRefusal({ pending, devPush: 1 }, pending) ?? "", /dev-push/);
    assert.match(applyRefusal({ pending: [], devPush: 0 }, []) ?? "", /nothing is pending/);
    assert.match(applyRefusal({ pending, devPush: 0 }, ["other"]) ?? "", /does not equal/);
    assert.match(applyRefusal({ pending: [...pending, "later"], devPush: 0 }, pending) ?? "", /does not equal/);
  });
});
