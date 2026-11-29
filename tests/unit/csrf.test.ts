import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { SanitizedConfig } from "payload";

import { LOCAL_PORTS, PRODUCTION_ORIGIN, csrfOrigins } from "../../payload/csrf";

/**
 * Payload `csrf` allow-list (M4 PR-2, SECURITY-REVIEW-M4 §5 O1, Owner
 * answer A): `https://mahira.id`; on Preview also the deployment and branch
 * origins; locally also localhost 3000/3100/3200. The effect over HTTP is
 * AD9/AD10 (integration area `admin`).
 */
const LOCAL = LOCAL_PORTS.map((port) => `http://localhost:${port}`);

describe("payload/csrf.ts — csrf allow-list (M4 PR-2, O1)", () => {
  test("CSU1 Production: https://mahira.id only, whatever the Vercel URL variables hold", () => {
    assert.equal(PRODUCTION_ORIGIN, "https://mahira.id");
    assert.deepEqual(csrfOrigins({ VERCEL_ENV: "production" }), ["https://mahira.id"]);
    assert.deepEqual(
      csrfOrigins({ VERCEL_ENV: "production", VERCEL_URL: "mahira-foundation-abc123-team.vercel.app", VERCEL_BRANCH_URL: "mahira-foundation-git-x-team.vercel.app" }),
      ["https://mahira.id"],
    );
    assert.deepEqual(csrfOrigins({ VERCEL_ENV: "development" }), ["https://mahira.id"], "another Vercel environment: no localhost");
  });

  test("CSU2 Preview: + https://<VERCEL_URL> and https://<VERCEL_BRANCH_URL> when set; values that are not bare host names are skipped; no localhost", () => {
    const deployment = "mahira-foundation-abc123-mahiraindodev-2070.vercel.app";
    const branch = "mahira-foundation-git-feat-x-mahiraindodev-2070.vercel.app";
    assert.deepEqual(csrfOrigins({ VERCEL_ENV: "preview", VERCEL_URL: deployment, VERCEL_BRANCH_URL: branch }), [
      "https://mahira.id",
      `https://${deployment}`,
      `https://${branch}`,
    ]);
    assert.deepEqual(csrfOrigins({ VERCEL_ENV: "preview", VERCEL_URL: deployment }), ["https://mahira.id", `https://${deployment}`]);
    assert.deepEqual(csrfOrigins({ VERCEL_ENV: "preview" }), ["https://mahira.id"]);
    for (const bad of ["https://evil.example", "evil.example/path", "evil.example:8443", "user@evil.example", "localhost", "", " evil.example"]) {
      assert.deepEqual(csrfOrigins({ VERCEL_ENV: "preview", VERCEL_URL: bad }), ["https://mahira.id"], `VERCEL_URL ${JSON.stringify(bad)}`);
    }
    assert.deepEqual(csrfOrigins({ VERCEL_ENV: "preview", VERCEL_URL: deployment, VERCEL_BRANCH_URL: deployment }), ["https://mahira.id", `https://${deployment}`], "no duplicates");
  });

  test("CSU3 local (VERCEL_ENV unset or \"\"): + localhost 3000, 3100, 3200; payload.config.ts sets exactly that list", async () => {
    assert.deepEqual(csrfOrigins({}), ["https://mahira.id", ...LOCAL]);
    assert.deepEqual(csrfOrigins({ VERCEL_ENV: "" }), ["https://mahira.id", ...LOCAL]);
    // The config reads the env at import time; dummy CMS values, nothing connects.
    delete process.env.VERCEL_ENV;
    Object.assign(process.env, {
      PAYLOAD_SECRET: "unit-test-dummy-secret-1234",
      CMS_SUPABASE_DATABASE_URI: "postgresql://unit:unit@127.0.0.1:1/postgres",
      APP_SUPABASE_URL: "https://example.invalid",
      APP_SUPABASE_S3_ACCESS_KEY_ID: "unit-test-dummy",
      APP_SUPABASE_S3_SECRET_ACCESS_KEY: "unit-test-dummy",
      NODE_ENV: "production",
      DISABLE_PAYLOAD_HMR: "true",
    });
    const config: SanitizedConfig = await (await import("@payload-config")).default;
    assert.deepEqual(config.csrf, ["https://mahira.id", ...LOCAL]);
  });
});
