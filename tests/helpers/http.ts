import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

/**
 * HTTP helpers for the DB integration tests (M3-10). The server is the
 * `next start` that `bun run test:integration` starts on TEST_BASE_URL.
 * Redirects are never followed, so a 3xx is seen as such. Request bodies of
 * auth calls, passwords and tokens are never printed.
 */
export const BASE_URL = (process.env.TEST_BASE_URL ?? "http://localhost:3100").replace(/\/+$/, "");

export type JsonObject = Record<string, unknown>;
export type RestResult = { status: number; body: JsonObject };
type RestError = { message?: string; data?: { errors?: { path?: string; message?: string }[] } };
type Raw = { status: number; headers: Headers; text: string };

/** "<message>: <cause code> <cause message>", without request data. */
function networkError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause as { code?: string; message?: string } | undefined;
  return cause ? `${error.message}: ${cause.code ?? ""} ${cause.message ?? ""}`.trim() : error.message;
}

/**
 * The headers plus `Sec-Fetch-Site: same-origin` unless the caller set it,
 * the way a browser sends a request from the site itself. Since M4 PR-2 the
 * Payload `csrf` allow-list (payload/csrf.ts) ignores the staff cookie on a
 * request with neither a listed `Origin` nor that header; AD9/AD10 send
 * their own values.
 */
export function sameOriginHeaders(headers: HeadersInit | undefined = {}): Headers {
  const merged = new Headers(headers);
  if (!merged.has("Sec-Fetch-Site")) merged.set("Sec-Fetch-Site", "same-origin");
  return merged;
}

/**
 * One request, body read included. A GET is retried once on a transport
 * error (e.g. a keep-alive socket the server closed between two requests);
 * GET is idempotent, other methods are never retried. The retry is reported
 * on stderr with method, path and error only. Throws when it still fails.
 */
async function request(method: string, path: string, init: RequestInit): Promise<Raw> {
  const once = async (): Promise<Raw> => {
    const response = await fetch(`${BASE_URL}${path}`, { ...init, headers: sameOriginHeaders(init.headers), method, redirect: "manual" });
    return { status: response.status, headers: response.headers, text: await response.text() };
  };
  try {
    return await once();
  } catch (error) {
    if (method !== "GET") throw error;
    process.stderr.write(`[http] GET ${path}: ${networkError(error)}; retrying once\n`);
    return once();
  }
}

/** JSON request; status 0 (and body.fetchError) when the server cannot be reached. */
export async function rest(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<RestResult> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `JWT ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  try {
    const raw = await request(method, path, {
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    let body: JsonObject = {};
    try {
      body = raw.text ? (JSON.parse(raw.text) as JsonObject) : {};
    } catch {
      body = { nonJson: true };
    }
    return { status: raw.status, body };
  } catch (error) {
    return { status: 0, body: { fetchError: networkError(error) } };
  }
}

/** Error messages of a Payload REST error body (field errors first). */
export function restErrors(body: JsonObject): string {
  const errors = (Array.isArray(body.errors) ? body.errors : []) as RestError[];
  return errors
    .map((error) =>
      error.data?.errors?.length
        ? error.data.errors.map((item) => `${item.path}: ${item.message}`).join("; ")
        : (error.message ?? ""),
    )
    .join(" | ");
}

/** "HTTP <status> [<errors>]", safe for assertion messages. */
export function restFact(result: RestResult): string {
  const errors = restErrors(result.body);
  const fetchError = typeof result.body.fetchError === "string" ? ` (${result.body.fetchError})` : "";
  return `HTTP ${result.status}${errors ? ` [${errors}]` : ""}${fetchError}`;
}

export function restDoc(result: RestResult): JsonObject {
  const doc = result.body.doc;
  return doc && typeof doc === "object" ? (doc as JsonObject) : {};
}

export type PageResult = {
  status: number;
  location: string;
  postponed: boolean;
  body: string;
  /** Every Set-Cookie header (values may hold session data: assert on names, never print). */
  setCookies: string[];
  cacheControl: string;
  error?: string;
};

function pageResult(raw: Raw): PageResult {
  return {
    status: raw.status,
    location: raw.headers.get("location") ?? "",
    postponed: raw.headers.get("x-nextjs-postponed") === "1",
    body: raw.text,
    setCookies: raw.headers.getSetCookie(),
    cacheControl: raw.headers.get("cache-control") ?? "",
  };
}

function failedPage(error: unknown): PageResult {
  return { status: 0, location: "", postponed: false, body: "", setCookies: [], cacheControl: "", error: networkError(error) };
}

/** GET without following redirects; `headers` e.g. a Cookie or `RSC: 1` (never printed). */
export async function getPage(path: string, headers: Record<string, string> = {}): Promise<PageResult> {
  try {
    return pageResult(await request("GET", path, { headers }));
  } catch (error) {
    return failedPage(error);
  }
}

/** POST of an urlencoded form (as a native <form method="post">), without following redirects; never retried. */
export async function postForm(
  path: string,
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<PageResult> {
  try {
    const body = new URLSearchParams(fields).toString();
    return pageResult(
      await request("POST", path, {
        headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
        body,
      }),
    );
  } catch (error) {
    return failedPage(error);
  }
}

export function pageFact(result: PageResult): string {
  return `HTTP ${result.status}${result.location ? ` -> ${result.location}` : ""}${result.error ? ` (${result.error})` : ""}`;
}

/** Logs in through REST; returns the JWT or undefined. Prints nothing. */
export async function login(email: string, password: string): Promise<string | undefined> {
  const result = await rest("POST", "/api/users/login", { body: { email, password } });
  return typeof result.body.token === "string" ? result.body.token : undefined;
}

/**
 * The test server's log (FR-026 download log lines, M4-02). The runner
 * passes the log file of the `next start` it started as TEST_SERVER_LOG.
 * The log can hold anything the server printed, so callers keep only the
 * lines they parse and never print a whole line in an assertion message
 * before its keys are checked.
 */
function serverLogFile(): string {
  const file = process.env.TEST_SERVER_LOG;
  if (!file) throw new Error("TEST_SERVER_LOG is not set; run the integration tests with `bun run test:integration`.");
  return file;
}

/** Current end of the server log in bytes; pass it to downloadLogLinesSince. */
export function serverLogMark(): number {
  return statSync(serverLogFile()).size;
}

export type DownloadLogEntry = Record<string, unknown>;

const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function downloadEntriesSince(mark: number, event: string): DownloadLogEntry[] {
  const text = readFileSync(serverLogFile()).subarray(mark).toString("utf8");
  const entries: DownloadLogEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith("{")) continue;
    try {
      const value = JSON.parse(line) as unknown;
      if (value && typeof value === "object" && (value as DownloadLogEntry).event === event) entries.push(value as DownloadLogEntry);
    } catch {
      // Not a JSON line.
    }
  }
  return entries;
}

/**
 * The download log entries (`event` = `file-download` or `toolkit-download`)
 * the server wrote after `mark`: waits up to 5 s for `expected` entries, then
 * 300 ms more so an extra line would be seen too.
 */
export async function downloadLogLinesSince(mark: number, event: string, expected = 1): Promise<DownloadLogEntry[]> {
  const deadline = Date.now() + 5_000;
  while (downloadEntriesSince(mark, event).length < expected && Date.now() < deadline) await sleepMs(100);
  await sleepMs(300);
  return downloadEntriesSince(mark, event);
}

/** Keys of a download log line (lib/publications/file-download.ts downloadLogLine), in order. */
export const DOWNLOAD_LOG_KEYS = ["event", "fileId", "level", "result"] as const;

/**
 * Exactly one entry, with exactly the four keys (checked first, the message
 * names keys only), equal to `expected`, and none of `absent` (e.g. an
 * email or user id) anywhere in it (the message says only which index).
 */
export function assertOneDownloadLog(entries: DownloadLogEntry[], expected: DownloadLogEntry, label: string, absent: string[] = []): void {
  assert.equal(entries.length, 1, `${label}: ${entries.length} download log lines, expected 1`);
  const entry = entries[0] as DownloadLogEntry;
  assert.deepEqual(Object.keys(entry), [...DOWNLOAD_LOG_KEYS], `${label}: log keys ${Object.keys(entry).join(",")}`);
  const text = JSON.stringify(entry);
  for (const [index, value] of absent.entries()) assert.equal(text.includes(value), false, `${label}: forbidden value #${index} in the log line`);
  assert.deepEqual(entry, expected, `${label}: log line`);
}

/** Fails unless GET / answers 200. */
export async function assertServerUp(): Promise<void> {
  const home = await getPage("/");
  if (home.status !== 200) {
    throw new Error(
      `No server answering GET / with 200 at ${BASE_URL} (${pageFact(home)}). ` +
      "Run the integration tests with `bun run test:integration`, which builds and starts it.",
    );
  }
}
