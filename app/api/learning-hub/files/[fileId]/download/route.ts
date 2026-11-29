import type { NextRequest } from "next/server";

import { getPublicToolkitFileDownload } from "@/lib/cms/public-content";
import { isLocale } from "@/lib/i18n/locales";
import {
  downloadLogLine,
  downloadLogResult,
  downloadResponse,
  parseFileId,
  type DownloadLogLevel,
  type DownloadOutcome,
} from "@/lib/publications/file-download";
import { isCmsEnabled } from "@/payload/env";

/**
 * Public toolkit file download (M3-13, DECISIONS §2.16 decision 9, §2.17
 * decision 5A): the download link of the file panel on a toolkit page,
 * `/api/learning-hub/files/{fileId}/download?locale=id|en`. The path is
 * fixed, so the page locale is a required query value (the toolkit must be
 * visible in that locale). getPublicToolkitFileDownload checks the file and
 * the live toolkit as an anonymous visitor on every request; then the
 * answer is 307 to a 60 s signed URL of the private bucket, signed so that
 * storage answers `Content-Disposition: attachment` with the stored file
 * name. Every denial (CMS off, invalid or unknown id, missing or unknown
 * locale, draft, unpublished, not visible in that locale, inactive Topic,
 * file not ready or not on that toolkit) is the same 404; a database or
 * storage failure is 503 (the log carries the error name only, never a
 * URL). `Cache-Control: no-store` and `X-Robots-Tag: noindex` on every
 * answer (lib/publications/file-download.ts, shared with
 * /api/files/{id}/download). No session is read: a staff login gives no
 * bypass here; staff open files in /admin. No audit table, count or rate
 * limit (the rate limit is a Vercel WAF rule, DECISIONS §2.22 decision 11).
 *
 * FR-026 (M4-02, DECISIONS §2.22 decision 10; the Owner's answer 5 to the
 * M4 PR-1 plan): with the CMS on, every request writes exactly one log line
 * like the publication route, event `toolkit-download`; level `public` for
 * an allowed download (toolkit files have no other level), null otherwise.
 * No locale, user id, IP address, URL or signed URL.
 *
 * proxy.ts answers 404 while the CMS is off (`/api/:path*`); the check here
 * repeats it. This static route wins over Payload's `/api/[...slug]`
 * (Payload has no `learning-hub` collection; the global is under
 * `/api/globals/learning-hub`).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ fileId: string }> }) {
  if (!isCmsEnabled()) return downloadResponse({ kind: "not-found" });
  const id = parseFileId((await params).fileId);
  const locale = request.nextUrl.searchParams.get("locale");
  let outcome: DownloadOutcome = { kind: "not-found" };
  if (id !== null && locale !== null && isLocale(locale)) {
    try {
      const url = await getPublicToolkitFileDownload(id, locale);
      if (url) outcome = { kind: "redirect", url };
    } catch {
      // Logged by getPublicToolkitFileDownload (error name only).
      outcome = { kind: "unavailable" };
    }
  }
  const level: DownloadLogLevel = outcome.kind === "redirect" ? "public" : null;
  console.info(downloadLogLine("toolkit-download", id, level, downloadLogResult(outcome, level)));
  return downloadResponse(outcome);
}
