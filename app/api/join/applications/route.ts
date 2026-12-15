import { randomBytes } from "node:crypto";
import config from "@payload-config";
import { NextResponse, type NextRequest } from "next/server";
import { getPayload } from "payload";

import { isSameOrigin } from "@/lib/auth/validation";
import { ApplicationSaveError, submitApplication } from "@/lib/cms/join-applications";
import { getApplicationsOpen, getOpportunityForApplication } from "@/lib/cms/public-content";
import { readErrorLabel } from "@/lib/home/homepage-view";
import {
  checkCv,
  cvObjectName,
  isHoneypotFilled,
  MAX_BODY_BYTES,
  MAX_READ_BYTES,
  orderFields,
  parseApplication,
  readFormLocale,
  readOpportunityId,
  type FieldKey,
} from "@/lib/join/application-input";
import { applyStatusHref, joinPath, type ApplyStatus } from "@/lib/join/opportunity-view";
import { isCmsEnabled } from "@/payload/env";

/**
 * The Join application form (M8-03, DECISIONS §2.27; Owner answers 13–18):
 * `POST /api/join/applications`, a full-document multipart POST from the
 * apply page, answered with 303 → GET of a page (DECISIONS §2.10). POST
 * only: Next answers other methods with 405. No login (answer 13); spam
 * control is this honeypot plus the Vercel WAF rate limit (DECISIONS §2.22
 * decision 11), no CAPTCHA. The checks, in order:
 *
 * 1. CMS off: 404 (proxy.ts answers it first for `/api/:path*`).
 * 2. No same-origin `Origin` header: 403, nothing read.
 * 3. No Content-Length, or more than MAX_READ_BYTES (4.5 MiB): 303 to
 *    `/id/join`, the body is not read.
 * 4. The form cannot be read: 303 to `/id/join`.
 * 5. No valid locale field: 404.
 * 6. The position is not visible in that locale now (draft, unpublished,
 *    EN box unchecked, unknown or invalid id): 303 to `/{locale}/join`.
 * 7. Honeypot filled: 303 `?status=sent` and nothing is stored.
 * 8. The `join-settings` switch is off (or cannot be read: fail closed):
 *    303 `?status=closed`, nothing stored (answer 18).
 * 9. Any field invalid (lib/join/application-input.ts parseApplication),
 *    or the CV is missing, not a PDF, over 2 MB, or the body is over
 *    MAX_BODY_BYTES: 303 `?status=invalid&fields=<keys>`, nothing stored.
 * 10. CV and application stored (lib/cms/join-applications.ts): 303
 *    `?status=sent`; a failed save: 303 `?status=error`.
 *
 * Redirect targets are built from server data only (the slug of the
 * opportunity record, known field keys). Every answer has
 * `Cache-Control: no-store` and `X-Robots-Tag: noindex`. With the CMS on,
 * every request writes exactly one log line
 * `{"event":"join-application","result":…}` with `result` one of sent,
 * honeypot, closed, invalid, unavailable, error, forbidden: no name, email,
 * IP address, file name or URL. The applicant gets the on-screen
 * confirmation only; the app sends no email (answer 16). This static route
 * wins over Payload's `/api/[...slug]` (no Payload collection is called
 * `join`).
 */
type Result = "sent" | "honeypot" | "closed" | "invalid" | "unavailable" | "error" | "forbidden";

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } as const;

function plain(status: 403 | 404): Response {
  return new Response(status === 404 ? "Not Found" : "Forbidden", { status, headers: HEADERS });
}

function seeOther(request: NextRequest, path: string): Response {
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  for (const [name, value] of Object.entries(HEADERS)) response.headers.set(name, value);
  return response;
}

/** The declared body size, or null when the header is missing or not a number. */
function contentLength(headers: Headers): number | null {
  const value = headers.get("content-length");
  return value !== null && /^\d{1,12}$/.test(value) ? Number(value) : null;
}

async function handle(request: NextRequest): Promise<{ result: Result; response: Response }> {
  if (!isSameOrigin(request.headers)) return { result: "forbidden", response: plain(403) };
  const length = contentLength(request.headers);
  if (length === null || length > MAX_READ_BYTES) return { result: "invalid", response: seeOther(request, joinPath("id")) };

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { result: "invalid", response: seeOther(request, joinPath("id")) };
  }
  const locale = readFormLocale(form);
  if (locale === null) return { result: "invalid", response: plain(404) };

  const id = readOpportunityId(form);
  let opportunity: { id: number; slug: string } | null = null;
  if (id !== null) {
    try {
      opportunity = await getOpportunityForApplication(locale, id);
    } catch {
      // Logged by getOpportunityForApplication (error name only).
      return { result: "error", response: seeOther(request, joinPath(locale)) };
    }
  }
  if (opportunity === null) return { result: "unavailable", response: seeOther(request, joinPath(locale)) };
  const { slug } = opportunity;
  const back = (status: ApplyStatus, fields: FieldKey[] = []) => seeOther(request, applyStatusHref(locale, slug, status, fields));

  if (isHoneypotFilled(form)) return { result: "honeypot", response: back("sent") };
  if (!(await getApplicationsOpen())) return { result: "closed", response: back("closed") };

  const parsed = parseApplication(form, { opportunity: opportunity.id, locale, now: Date.now() });
  const cv = length > MAX_BODY_BYTES ? ({ ok: false } as const) : await checkCv(form.get("cv"));
  if (!parsed.ok || !cv.ok) {
    const fields: FieldKey[] = [...(parsed.ok ? [] : parsed.fields), ...(cv.ok ? [] : (["cv"] as const))];
    return { result: "invalid", response: back("invalid", orderFields(fields)) };
  }

  try {
    const payload = await getPayload({ config });
    await submitApplication(payload, parsed.value, { data: cv.data, name: cvObjectName(cv.name, randomBytes(12).toString("hex")) });
  } catch (error) {
    // submitApplication logs its own failures; a failed Payload init is logged here. Error names only, never the input.
    if (!(error instanceof ApplicationSaveError)) console.error("[join-application] CMS init failed:", readErrorLabel(error));
    return { result: "error", response: back("error") };
  }
  return { result: "sent", response: back("sent") };
}

export async function POST(request: NextRequest) {
  if (!isCmsEnabled()) return plain(404);
  const { result, response } = await handle(request);
  console.info(JSON.stringify({ event: "join-application", result }));
  return response;
}
