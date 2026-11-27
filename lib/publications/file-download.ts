/**
 * The public download route `GET /api/files/{fileId}/download` (M3-08,
 * DECISIONS §2.14 items 2 and 6; M5-04, §2.18 decision 12). Pure: no I/O,
 * no Payload import.
 *
 * Answers: 307 to a short-lived signed URL when every check passed (the URL
 * asks storage for `Content-Disposition: attachment`, see
 * attachmentDisposition); 303 to the login page with an internal return
 * path for a `registered` file without a valid public session; 404 for
 * every other denial (CMS off, invalid or unknown id, draft, unpublished,
 * `subscriber`, unverified email, file not ready), so a denial says nothing
 * about the file; 503 when the database or the storage failed. Every
 * answer has `Cache-Control: no-store` (a signed URL is a bearer credential
 * and must not be cached) and `X-Robots-Tag: noindex` (PDFs are not
 * indexed; DEC-021).
 *
 * When the route read the public session (`registered` files only), the
 * answer also carries the cookies Supabase set (a refreshed session or
 * removals) and its cache headers, then `Cache-Control: private, no-store`.
 *
 * Since M4-02 both download routes write one log line per request
 * (downloadLogLine); the toolkit route shares this module.
 */
export const DOWNLOAD_HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } as const;

/** Cache-Control of an answer that read the public session. */
export const SESSION_CACHE_CONTROL = "private, no-store";

/** Largest id of the Postgres `integer` primary key; a bigger number is never a record. */
const MAX_ID = 2_147_483_647;

/** The `{fileId}` segment as a record id: digits without a leading zero, at most the integer range; else null. */
export function parseFileId(value: string | null | undefined): number | null {
  if (typeof value !== "string" || !/^[1-9][0-9]{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= MAX_ID ? id : null;
}

/** Path of the download link of a file on the detail page. */
export function downloadPath(id: number): string {
  return `/api/files/${id}/download`;
}

/** Name of a download whose stored name has no character left after cleaning. */
const FALLBACK_FILENAME = "download.pdf";

/**
 * `Content-Disposition` that storage sends with a signed download (Owner
 * 2026-11-16, DECISIONS §2.14 item 6): `attachment`, so the browser saves
 * the PDF instead of opening it inline, with the stored file name in both
 * forms of RFC 6266: `filename="…"` as an ASCII fallback and
 * `filename*=UTF-8''…` with the exact name percent-encoded (RFC 8187).
 * Control characters (CR, LF, …) are dropped from both forms; the fallback
 * turns non-ASCII characters, `"`, `\` and `%` into `_`. So the value never
 * ends the header or the quoted string, whatever the stored name holds.
 */
export function attachmentDisposition(filename: string): string {
  const name = filename.toWellFormed().replace(/[\u0000-\u001f\u007f-\u009f]/g, "") || FALLBACK_FILENAME;
  const ascii = name.replace(/[^\u0020-\u007e]|["\\%]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export type DownloadOutcome =
  | { kind: "redirect"; url: string }
  | { kind: "login"; location: string }
  | { kind: "not-found" }
  | { kind: "unavailable" };

/**
 * The HTTP answer of the download route; the signed URL goes only into
 * `Location`. `base` is the request URL: the login `Location` is absolute
 * on the request's own origin. The session cookies, when the route read the
 * session, are added by lib/auth/download-session.ts withSessionWrites.
 */
export type DownloadLogEvent = "file-download" | "toolkit-download";

/** Effective level of the file when the checks found one; null for an unknown, hidden or unread file. */
export type DownloadLogLevel = "public" | "registered" | null;

/**
 * `allowed` 307, `login` 303, `denied` 404 of a file visitors can see (an
 * unverified public user on a `registered` file), `not-found` every other
 * 404, `unavailable` 503.
 */
export type DownloadLogResult = "allowed" | "login" | "denied" | "not-found" | "unavailable";

/** The log result of an answer; a 404 is `denied` only when the level is known. */
export function downloadLogResult(outcome: DownloadOutcome, level: DownloadLogLevel): DownloadLogResult {
  if (outcome.kind === "redirect") return "allowed";
  if (outcome.kind === "login") return "login";
  if (outcome.kind === "unavailable") return "unavailable";
  return level === null ? "not-found" : "denied";
}

/**
 * The one log line of a download request (FR-026 as narrowed by DECISIONS
 * §2.22 decision 10: no audit table at launch, per-user audit in M7): JSON
 * with exactly the event, the parsed file id (null when the path segment
 * is not an id; the raw segment is never logged), the level and the
 * result. Never a user id, email, IP address, URL, query or signed URL;
 * the log platform adds the timestamp.
 */
export function downloadLogLine(event: DownloadLogEvent, fileId: number | null, level: DownloadLogLevel, result: DownloadLogResult): string {
  return JSON.stringify({ event, fileId, level, result });
}

export function downloadResponse(outcome: DownloadOutcome, base?: string): Response {
  if (outcome.kind === "redirect") {
    return new Response(null, { status: 307, headers: { ...DOWNLOAD_HEADERS, Location: outcome.url } });
  }
  if (outcome.kind === "login") {
    const location = base ? new URL(outcome.location, base).toString() : outcome.location;
    return new Response(null, { status: 303, headers: { ...DOWNLOAD_HEADERS, Location: location } });
  }
  if (outcome.kind === "unavailable") {
    return new Response("File could not be loaded", { status: 503, headers: DOWNLOAD_HEADERS });
  }
  return new Response("Not Found", { status: 404, headers: DOWNLOAD_HEADERS });
}
