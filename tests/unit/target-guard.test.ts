import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { databaseSsl, isLoopbackDatabase } from "../../payload/db/ssl";
import { SUPABASE_ROOT_CA_2021 } from "../../payload/db/supabase-root-ca";
import { CMS_ENV_NAMES } from "../../payload/env";
import { MAHIRA_APP_REF, MAHIRA_CMS_REF, assertSafeTestTarget, namesSupabase, testDatabaseProblem } from "../helpers/target-guard";

/**
 * Target guard of the DB integration tests and the E2E harness (M4 PR-2,
 * DECISIONS §2.23 decision 7) and the TLS choice of the CMS pool
 * (payload/db/ssl.ts). Both Supabase projects are production, so the guard
 * accepts the loopback test database only and refuses anything that names
 * Supabase. URIs here are dummies; nothing connects.
 */
const PASSWORD = "unit-test-dummy-password-1234";
const LOCAL = [
  `postgresql://mahira_test:${PASSWORD}@127.0.0.1:54329/mahira_test`,
  `postgresql://mahira_test:${PASSWORD}@localhost:54329/mahira_test`,
  `postgres://mahira_test:${PASSWORD}@[::1]:54329/mahira_test`,
  `postgresql://mahira_test:${PASSWORD}@LOCALHOST:54329/mahira_test`,
];
const SUPABASE = [
  `postgresql://postgres.${MAHIRA_CMS_REF}:${PASSWORD}@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`,
  `postgresql://postgres.${MAHIRA_CMS_REF}:${PASSWORD}@aws-0-eu-west-1.pooler.supabase.com:6543/postgres`,
  `postgresql://postgres:${PASSWORD}@db.${MAHIRA_CMS_REF}.supabase.co:5432/postgres`,
  `postgresql://postgres.${MAHIRA_APP_REF}:${PASSWORD}@aws-1-eu-central-1.pooler.supabase.com:5432/postgres`,
  // A tunnel on localhost to a production project: the user still names the ref.
  `postgresql://postgres.${MAHIRA_CMS_REF}:${PASSWORD}@127.0.0.1:5432/postgres`,
  // pg reads `host` from the query and would connect there.
  `postgresql://u:${PASSWORD}@localhost:54329/postgres?host=aws-0-eu-west-1.pooler.supabase.com`,
  // Percent-encoded and upper case.
  `postgresql://postgres%2E${MAHIRA_CMS_REF.toUpperCase()}:${PASSWORD}@127.0.0.1:5432/postgres`,
  `postgresql://u:${PASSWORD}@AWS-0-EU-WEST-1.POOLER.SUPABASE.COM:5432/postgres`,
  // Another Supabase project.
  `postgresql://postgres.abcdefghijklmnopqrst:${PASSWORD}@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`,
];
const OTHER = [
  `postgresql://u:${PASSWORD}@db.example.com:5432/postgres`,
  `postgresql://u:${PASSWORD}@10.0.0.5:5432/postgres`,
  `postgresql://u:${PASSWORD}@localhost:54329/postgres?hostaddr=10.0.0.5`,
  `postgresql://u:${PASSWORD}@localhost.example.com:54329/postgres`,
  `mysql://u:${PASSWORD}@127.0.0.1:3306/db`,
  "not a uri",
  "",
];

const GATE_NAMES = [...CMS_ENV_NAMES, "VERCEL_ENV"] as const;
let saved: Record<string, string | undefined> = {};

function setCms(uri: string): void {
  for (const name of CMS_ENV_NAMES) process.env[name] = "unit-test-dummy-value";
  process.env.CMS_SUPABASE_DATABASE_URI = uri;
}

function thrown(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return "";
}

beforeEach(() => {
  saved = {};
  for (const name of GATE_NAMES) {
    saved[name] = process.env[name];
    delete process.env[name];
  }
});

afterEach(() => {
  for (const name of GATE_NAMES) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

describe("payload/db/ssl.ts and tests/helpers/target-guard.ts (M4 PR-2)", () => {
  test("TGU1 loopback test database: accepted by the guard, no TLS; every other host keeps the verified Supabase CA", () => {
    for (const uri of LOCAL) {
      assert.equal(isLoopbackDatabase(uri), true, `loopback: ${uri.replace(PASSWORD, "***")}`);
      assert.equal(testDatabaseProblem(uri), null, "guard accepts the loopback database");
      assert.equal(databaseSsl(uri), false, "no TLS on loopback");
    }
    for (const uri of [...SUPABASE.filter((value) => !value.includes("127.0.0.1") && !value.includes("localhost")), ...OTHER, undefined]) {
      assert.deepEqual(databaseSsl(uri), { ca: SUPABASE_ROOT_CA_2021 }, "verified TLS off loopback (and for an unset URI)");
    }
  });

  test("TGU2 Supabase in host, user or query (encoded, any case, any project) or a non-loopback target: refused, message names the variable only", () => {
    for (const uri of SUPABASE) {
      assert.equal(namesSupabase(uri), true, "names Supabase");
      const problem = testDatabaseProblem(uri) ?? "";
      assert.match(problem, /^CMS_SUPABASE_DATABASE_URI points at Supabase/, "Supabase refusal");
      assert.equal(problem.includes(PASSWORD) || problem.includes("pooler") || problem.includes(MAHIRA_CMS_REF), false, "no value in the message");
    }
    for (const uri of OTHER) {
      const problem = testDatabaseProblem(uri) ?? "";
      assert.match(problem, /^CMS_SUPABASE_DATABASE_URI is not a postgres URI on localhost/, "non-loopback refusal");
      assert.equal(problem.includes(PASSWORD), false, "no value in the message");
    }
  });

  test("TGU3 assertSafeTestTarget: VERCEL_ENV set, a Supabase URI (also with the set incomplete), an incomplete set → refused; full set on loopback → passes", () => {
    setCms(LOCAL[0] as string);
    assert.equal(thrown(() => assertSafeTestTarget()), "", "loopback with the full set");
    process.env.VERCEL_ENV = "preview";
    assert.match(thrown(() => assertSafeTestTarget()), /VERCEL_ENV is set/);
    delete process.env.VERCEL_ENV;
    for (const uri of SUPABASE) {
      setCms(uri);
      const message = thrown(() => assertSafeTestTarget());
      assert.match(message, /^Integration tests refused: CMS_SUPABASE_DATABASE_URI points at Supabase/, "full set, Supabase URI");
      assert.equal(message.includes(PASSWORD), false, "no value in the message");
      delete process.env.PAYLOAD_SECRET;
      assert.match(thrown(() => assertSafeTestTarget()), /points at Supabase/, "Supabase refused before the completeness check");
    }
    setCms(LOCAL[0] as string);
    delete process.env.APP_SUPABASE_URL;
    assert.match(thrown(() => assertSafeTestTarget()), /CMS environment incomplete; missing: APP_SUPABASE_URL\./);
    setCms(OTHER[0] as string);
    assert.match(thrown(() => assertSafeTestTarget()), /is not a postgres URI on localhost/);
  });
});
