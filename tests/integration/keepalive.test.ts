import assert from "node:assert/strict";
import { before, describe, test } from "node:test";

import { BASE_URL, assertServerUp, downloadLogLinesSince, serverLogMark } from "../helpers/http";

/**
 * Keep-alive route `GET /api/keepalive` (M4-04, DECISIONS §2.23 decision 13;
 * Owner answer 2) against the integration server. The runner
 * (scripts/test-integration.ts) starts the server with a random CRON_SECRET
 * for this run and passes the same value to this file; it is never printed.
 * KA2 runs `SELECT 1` on the local test database and one `ListObjectsV2`
 * (MaxKeys 1) on the APP project's `publication-files` bucket with the local
 * key pair: read-only, nothing is written.
 */
const SECRET = process.env.CRON_SECRET ?? "";

type Answer = { status: number; cacheControl: string; robots: string; text: string };

async function keepalive(headers: Record<string, string>): Promise<Answer> {
  const response = await fetch(`${BASE_URL}/api/keepalive`, { headers, redirect: "manual" });
  return {
    status: response.status,
    cacheControl: response.headers.get("cache-control") ?? "",
    robots: response.headers.get("x-robots-tag") ?? "",
    text: await response.text(),
  };
}

describe("keep-alive route (M4-04)", () => {
  before(async () => {
    if (SECRET === "") throw new Error("CRON_SECRET is not set; run this file through `bun run test:integration`.");
    await assertServerUp();
  });

  test("KA1 no, a wrong or a malformed Authorization header: 401 Unauthorized, no-store, noindex, nothing of the checks", async () => {
    for (const [label, headers] of [
      ["no header", {}],
      ["wrong secret", { Authorization: "Bearer wrong-secret" }],
      ["secret + suffix", { Authorization: `Bearer ${SECRET}x` }],
      ["lower-case scheme", { Authorization: `bearer ${SECRET}` }],
      ["Basic scheme", { Authorization: `Basic ${SECRET}` }],
    ] as Array<[string, Record<string, string>]>) {
      const answer = await keepalive(headers);
      assert.equal(answer.status, 401, `${label}: HTTP ${answer.status}`);
      assert.equal(answer.cacheControl, "no-store", `${label}: Cache-Control`);
      assert.equal(answer.robots, "noindex", `${label}: X-Robots-Tag`);
      assert.equal(answer.text, "Unauthorized", `${label}: body`);
    }
  });

  test("KA2 Bearer <CRON_SECRET>: 200 {db:ok,storage:ok}, no-store, noindex; exactly one keepalive log line with the two states", async () => {
    const mark = serverLogMark();
    const answer = await keepalive({ Authorization: `Bearer ${SECRET}` });
    assert.equal(answer.status, 200, `HTTP ${answer.status}: ${answer.status === 503 ? answer.text : ""}`);
    assert.equal(answer.cacheControl, "no-store", "Cache-Control");
    assert.equal(answer.robots, "noindex", "X-Robots-Tag");
    assert.deepEqual(JSON.parse(answer.text), { db: "ok", storage: "ok" });
    const lines = await downloadLogLinesSince(mark, "keepalive");
    assert.equal(lines.length, 1, `keepalive log lines: ${lines.length}`);
    assert.deepEqual(lines[0], { event: "keepalive", db: "ok", storage: "ok" });
  });
});
