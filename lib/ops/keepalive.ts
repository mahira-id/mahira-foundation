import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Server-only. Keep-alive of the two Supabase Free projects (M4-04,
 * DECISIONS §2.23 decision 13; Owner answer 2, DECISIONS §2.24): a daily
 * Vercel Cron calls `GET /api/keepalive` (vercel.json) with
 * `Authorization: Bearer <CRON_SECRET>`; the route runs one light query on
 * the CMS database and one Storage request to the APP project, so neither
 * project is paused after a week without activity.
 *
 * This module holds the pure parts (secret check, result, responses); the
 * route wires in the database and the S3 client. Answers never carry an
 * error message, a bucket object or a secret; the log line carries the
 * error name only.
 */

export const KEEPALIVE_HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } as const;

const BEARER = "Bearer ";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * True only when CRON_SECRET is set (not empty) and the header is exactly
 * `Bearer <CRON_SECRET>`. Compared in constant time over SHA-256 digests,
 * so the comparison does not leak the secret's length or content.
 */
export function isAuthorizedCron(header: string | null | undefined, secret: string | null | undefined): boolean {
  if (!secret) return false;
  if (!header || !header.startsWith(BEARER)) return false;
  return timingSafeEqual(digest(header.slice(BEARER.length)), digest(secret));
}

export type PartState = "ok" | "failed";
export type KeepaliveResult = { db: PartState; storage: PartState; dbError?: string; storageError?: string };

function errorName(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z0-9_.-]{1,64}$/.test(reason.name) ? reason.name : "Error";
}

/** Runs both checks side by side; a failure of one never hides the other. */
export async function runKeepalive(checks: { query: () => Promise<unknown>; listObjects: () => Promise<unknown> }): Promise<KeepaliveResult> {
  const [db, storage] = await Promise.allSettled([checks.query(), checks.listObjects()]);
  const result: KeepaliveResult = { db: db.status === "fulfilled" ? "ok" : "failed", storage: storage.status === "fulfilled" ? "ok" : "failed" };
  if (db.status === "rejected") result.dbError = errorName(db.reason);
  if (storage.status === "rejected") result.storageError = errorName(storage.reason);
  return result;
}

/** The one log line per authorized run: event, both states, error names on failure. */
export function keepaliveLogLine(result: KeepaliveResult): string {
  return JSON.stringify({ event: "keepalive", ...result });
}

/** 200 `{db:"ok",storage:"ok"}`, or 503 with the state of each part (no error detail). */
export function keepaliveResponse(result: KeepaliveResult): Response {
  const ok = result.db === "ok" && result.storage === "ok";
  return Response.json({ db: result.db, storage: result.storage }, { status: ok ? 200 : 503, headers: KEEPALIVE_HEADERS });
}

export function unauthorizedResponse(): Response {
  return new Response("Unauthorized", { status: 401, headers: KEEPALIVE_HEADERS });
}

export function closedResponse(): Response {
  return new Response("Not Found", { status: 404, headers: KEEPALIVE_HEADERS });
}
