import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import {
  KEEPALIVE_HEADERS,
  closedResponse,
  isAuthorizedCron,
  keepaliveLogLine,
  keepaliveResponse,
  runKeepalive,
  unauthorizedResponse,
} from "../../lib/ops/keepalive";

/**
 * Keep-alive (M4-04, DECISIONS §2.23 decision 13; Owner answer 2): the cron
 * secret check, the result of the two checks, the answers and the log line.
 * No database and no storage: the checks are fakes. Over HTTP: integration
 * area `keepalive` (KA1, KA2) and G17 in the build matrix.
 */
const SECRET = "unit-test-dummy-cron-secret-0123456789";
const ROOT = path.resolve(import.meta.dirname, "..", "..");

function assertHeaders(response: Response, label: string): void {
  assert.equal(response.headers.get("cache-control"), "no-store", `${label}: Cache-Control`);
  assert.equal(response.headers.get("x-robots-tag"), "noindex", `${label}: X-Robots-Tag`);
}

describe("lib/ops/keepalive.ts (M4-04)", () => {
  test("KAU1 isAuthorizedCron: only `Bearer <CRON_SECRET>` with a set secret; unset/empty secret, no header, other schemes, case, spaces or another value → false", () => {
    assert.equal(isAuthorizedCron(`Bearer ${SECRET}`, SECRET), true);
    for (const secret of [undefined, null, ""]) {
      assert.equal(isAuthorizedCron(`Bearer ${secret ?? ""}`, secret), false, `secret ${JSON.stringify(secret)}`);
      assert.equal(isAuthorizedCron("Bearer ", secret), false, `secret ${JSON.stringify(secret)}, empty bearer`);
      assert.equal(isAuthorizedCron("Bearer undefined", secret), false, `secret ${JSON.stringify(secret)}, "undefined"`);
    }
    for (const header of [
      null,
      undefined,
      "",
      SECRET,
      `bearer ${SECRET}`,
      `Basic ${SECRET}`,
      `JWT ${SECRET}`,
      `Bearer  ${SECRET}`,
      `Bearer ${SECRET} `,
      `Bearer ${SECRET}x`,
      `Bearer ${SECRET.slice(0, -1)}`,
      "Bearer ",
    ]) {
      assert.equal(isAuthorizedCron(header, SECRET), false, `header ${JSON.stringify(header)?.replace(SECRET, "<secret>")}`);
    }
  });

  test("KAU2 runKeepalive: both checks run once, side by side; one failure never hides the other; only error names are kept", async () => {
    const calls: string[] = [];
    const ok = () => async () => {
      calls.push("ok");
    };
    const fail = (name: string, message: string) => async () => {
      calls.push("fail");
      const error = new Error(message);
      error.name = name;
      throw error;
    };
    assert.deepEqual(await runKeepalive({ query: ok(), listObjects: ok() }), { db: "ok", storage: "ok" });
    assert.equal(calls.length, 2, "two checks");
    const secretMessage = "password=dummy host=aws-0-eu-west-1.pooler.supabase.com";
    assert.deepEqual(await runKeepalive({ query: fail("DatabaseError", secretMessage), listObjects: ok() }), { db: "failed", storage: "ok", dbError: "DatabaseError" });
    assert.deepEqual(await runKeepalive({ query: ok(), listObjects: fail("AccessDenied", secretMessage) }), { db: "ok", storage: "failed", storageError: "AccessDenied" });
    assert.deepEqual(await runKeepalive({ query: fail("A", "x"), listObjects: fail("weird name with spaces", "y") }), {
      db: "failed",
      storage: "failed",
      dbError: "A",
      storageError: "Error",
    });
    const notAnError = await runKeepalive({ query: async () => Promise.reject("plain string"), listObjects: ok() });
    assert.equal(notAnError.dbError, "Error");
    const line = keepaliveLogLine({ db: "failed", storage: "ok", dbError: "DatabaseError" });
    assert.deepEqual(JSON.parse(line), { event: "keepalive", db: "failed", storage: "ok", dbError: "DatabaseError" });
    assert.equal(line.includes(secretMessage), false, "no error message in the log line");
  });

  test("KAU3 answers: 200/503 JSON with the two states only, 401 and 404 plain; all no-store + noindex; the route reads the header before anything else; vercel.json schedules it daily", async () => {
    const okResponse = keepaliveResponse({ db: "ok", storage: "ok" });
    assert.equal(okResponse.status, 200);
    assertHeaders(okResponse, "200");
    assert.deepEqual(await okResponse.json(), { db: "ok", storage: "ok" });
    const failed = keepaliveResponse({ db: "ok", storage: "failed", storageError: "AccessDenied" });
    assert.equal(failed.status, 503);
    assertHeaders(failed, "503");
    assert.deepEqual(await failed.json(), { db: "ok", storage: "failed" }, "no error name in the answer");
    const unauthorized = unauthorizedResponse();
    assert.equal(unauthorized.status, 401);
    assertHeaders(unauthorized, "401");
    assert.equal(await unauthorized.text(), "Unauthorized");
    const closed = closedResponse();
    assert.equal(closed.status, 404);
    assertHeaders(closed, "404");
    assert.deepEqual(KEEPALIVE_HEADERS, { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });

    const route = readFileSync(path.join(ROOT, "app", "api", "keepalive", "route.ts"), "utf8");
    const body = route.slice(route.indexOf("export async function GET("));
    const header = body.indexOf('request.headers.get("authorization")');
    assert.ok(header > 0, "the route reads the Authorization header");
    assert.ok(header < body.indexOf("isCmsEnabled()"), "before the CMS check (never prerendered)");
    assert.ok(body.indexOf("isAuthorizedCron(") < body.indexOf("runKeepalive("), "the secret is checked before any check runs");
    assert.match(body, /MaxKeys: 1/, "one object at most");
    const vercel = JSON.parse(readFileSync(path.join(ROOT, "vercel.json"), "utf8")) as { crons?: Array<{ path: string; schedule: string }> };
    assert.deepEqual(vercel.crons, [{ path: "/api/keepalive", schedule: "17 5 * * *" }]);
  });
});
