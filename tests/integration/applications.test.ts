import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import type { Payload } from "payload";

import { APPLICATION_CV_MAX_BYTES, MAX_BODY_BYTES, MAX_READ_BYTES } from "../../lib/join/application-input";
import { readCmsEnv } from "../../payload/env";
import type { ApplicationCv, Opportunity } from "../../payload/payload-types";
import { APPLICATIONS_BUCKET, storageClientConfig } from "../../payload/storage";
import { copyBuckets, missingBucketProblems } from "../../scripts/ops/backup";
import { cvObjectKey, cvRecordsWithoutObject, verifyBackupObjects } from "../../scripts/ops/restore-test";
import {
  areaEmail,
  areaLabel,
  areaPrefix,
  assertOwnerIntact,
  cleanupArea,
  countLeftovers,
  formatCounts,
  hookNote,
  randomPassword,
  readApplicationsOpen,
  setApplicationsOpen,
  totalOf,
} from "../helpers/fixtures";
import { BASE_URL, assertServerUp, downloadLogLinesSince, login, rest, restFact, serverLogMark } from "../helpers/http";
import { closeTestPayload, getTestPayload } from "../helpers/payload";
import { fixturePdf } from "../helpers/pdf";

/**
 * Join applications and their CVs (M8-03, DECISIONS §2.27; Owner answers
 * 13–18 and the approved form fields), area `applications`, against
 * `next start` with the full env (bun run test:integration): the form
 * endpoint `POST /api/join/applications` (Origin check, body limits,
 * honeypot, the `join-settings` switch, server-side validation, the
 * opportunity re-check), the Admin-only `applications` and
 * `application-cvs` collections and the CVs in the private bucket
 * `applications` of the APP project (`mahira.id`), opened by staff only
 * through the adapter's 60 s signed URL. JA15 runs the `ops:backup` bucket
 * copy with the ja1 fixture prefix (no other object is listed or
 * downloaded) into a temp folder outside the repository and the
 * `ops:restore-test` checks on it (Owner answer 5, DECISIONS §2.27).
 *
 * Fixtures: Admin fixture-test-applications-admin@example.invalid and Editor
 * fixture-test-applications-editor@example.invalid (REST tokens, never
 * printed); opportunities `open` (published, ID + EN, EN ready), `idonly`
 * (published, EN texts without the EN box) and `draft` (never published).
 * Every application uses the email fixture-test-applications-<tag>@example.invalid
 * and a CV named fixture-test-applications-<tag>.pdf, so its object key is
 * `fixture-test-applications-<tag>-<hex>.pdf`. Cleanup deletes the area's
 * records at the start and the end (the storage plugin deletes each CV
 * object), sweeps leftover `fixture-test-applications-` objects of the
 * bucket, asserts none is left and sets the switch back to its value at
 * the start. The Owner guard runs before any write and after cleanup.
 *
 * Signed URLs and object keys are bearer data: assertions print statuses,
 * booleans and paths without them; applicant fields are fixture text only.
 */
const AREA = "applications";
const PREFIX = areaPrefix(AREA);
const LABEL = areaLabel(AREA);
const ADMIN_EMAIL = areaEmail(AREA, "admin");
const EDITOR_EMAIL = areaEmail(AREA, "editor");
const ORIGIN = new URL(BASE_URL).origin;
/** Larger than any id in the database, inside the Postgres integer range. */
const UNKNOWN_ID = "2147483647";
/** Every fixture email ends with this; it never appears in an answer to a caller without read access. */
const EMAIL_DOMAIN_MARK = "@example.invalid";

type Locale = "id" | "en";
type Answer = { status: number; location: string; path: string; headers: Headers; body: string };
type Fields = Record<string, string | Blob | null>;

const email = (tag: string) => areaEmail(AREA, tag);
const cvName = (tag: string) => `${PREFIX}${tag}.pdf`;
const slug = (name: string, locale: Locale) => `${PREFIX}${name}${locale === "en" ? "-en" : ""}`;

/** A file part as a browser sends it (`type` is the declared MIME type). */
function fileOf(data: Buffer, name: string, type = "application/pdf"): File {
  return new File([new Uint8Array(data)], name, { type });
}

/** A date 30 days from now (UTC), as the date input sends it. */
function laterDate(): string {
  return new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
}

/** POST to the endpoint without following the redirect; `headers` replace the default same-origin Origin. */
async function post(body: BodyInit, headers: Record<string, string> = { Origin: ORIGIN }, init: RequestInit = {}): Promise<Answer> {
  const response = await fetch(`${BASE_URL}/api/join/applications`, { method: "POST", body, headers, redirect: "manual", ...init });
  const location = response.headers.get("location") ?? "";
  let path = "";
  if (location) {
    const url = new URL(location, BASE_URL);
    path = `${url.pathname}${url.search}`;
  }
  return { status: response.status, location, path, headers: response.headers, body: await response.text() };
}

/** Every answer of the endpoint: no-store + noindex. */
function assertPrivate(answer: Answer, label: string): void {
  assert.equal(answer.headers.get("cache-control"), "no-store", `${label}: Cache-Control`);
  assert.equal(answer.headers.get("x-robots-tag"), "noindex", `${label}: X-Robots-Tag`);
}

/** A 303 to `path` (pathname + query, same origin). */
function assertSeeOther(answer: Answer, path: string, label: string): void {
  assert.equal(answer.status, 303, `${label}: HTTP ${answer.status}`);
  assert.equal(new URL(answer.location, BASE_URL).origin, ORIGIN, `${label}: same-origin Location`);
  assert.equal(answer.path, path, `${label}: Location path`);
  assertPrivate(answer, label);
}

type Raw = { status: number; headers: Headers; bytes: Buffer };

/** GET without following redirects; the URL is never printed. */
async function rawGet(url: string, headers: Record<string, string> = {}): Promise<Raw> {
  const response = await fetch(url, { headers, redirect: "manual" });
  return { status: response.status, headers: response.headers, bytes: Buffer.from(await response.arrayBuffer()) };
}

/** The host, bucket path and TTL of a signed URL as booleans (never the URL itself). */
function signedUrlFacts(location: string | null, key: string): { storageHost: boolean; bucketPath: boolean; ttl60: boolean } {
  if (!location) return { storageHost: false, bucketPath: false, ttl60: false };
  const url = new URL(location);
  return {
    storageHost: url.protocol === "https:" && url.host.endsWith(".storage.supabase.co"),
    bucketPath: url.pathname === `/storage/v1/s3/${APPLICATIONS_BUCKET}/${key}`,
    ttl60: url.searchParams.get("X-Amz-Expires") === "60",
  };
}

describe("Join applications (M8-03: form endpoint, Admin-only records, CVs in the private bucket applications, signed URL)", () => {
  let payload: Payload | undefined;
  let s3: S3Client | undefined;
  let originalOpen: boolean | undefined;
  let adminToken: string | undefined;
  let editorToken: string | undefined;
  const opportunities = new Map<string, Opportunity>();

  function p(): Payload {
    if (!payload) throw new Error("Payload not initialised (before hook failed)");
    return payload;
  }
  function storage(): S3Client {
    if (!s3) throw new Error("S3 client not initialised (before hook failed)");
    return s3;
  }
  function admin(): string {
    if (!adminToken) throw new Error("admin login failed (before hook)");
    return adminToken;
  }
  function editor(): string {
    if (!editorToken) throw new Error("editor login failed (before hook)");
    return editorToken;
  }
  function opportunity(name: string): Opportunity {
    const record = opportunities.get(name);
    if (!record) throw new Error(`opportunity ${name} not created (before hook failed)`);
    return record;
  }

  /** The form a browser sends for `tag`: every required field, the hidden fields and a PDF CV; `null` drops a field. */
  function applicationForm(tag: string, overrides: Fields = {}, locale: Locale = "id"): FormData {
    const fields: Fields = {
      locale,
      opportunity: String(opportunity("open").id),
      fullName: `${LABEL}${tag}`,
      email: email(tag),
      phone: "+62 812-3456-7890",
      city: `${LABEL}kota`,
      currentStatus: "student",
      institution: `${LABEL}institusi`,
      fieldOfStudy: `${LABEL}bidang`,
      motivation: `${LABEL}motivasi ${tag}`,
      cv: fileOf(fixturePdf(`applications ${tag}`), cvName(tag)),
      availableFrom: laterDate(),
      availabilityDuration: "3 bulan",
      consent: "on",
      website: "",
      ...overrides,
    };
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) if (value !== null) form.append(name, value);
    return form;
  }

  async function applicationsOf(tag: string) {
    return (await p().find({ collection: "applications", where: { email: { equals: email(tag) } }, depth: 1, pagination: false, overrideAccess: true })).docs;
  }

  /** Object keys in the bucket that start with `fixture-test-applications-<tag>-` (or the whole area prefix). */
  async function objectKeys(tag?: string): Promise<string[]> {
    const prefix = tag === undefined ? PREFIX : `${PREFIX}${tag}-`;
    const keys: string[] = [];
    let token: string | undefined;
    do {
      const page = await storage().send(new ListObjectsV2Command({ Bucket: APPLICATIONS_BUCKET, Prefix: prefix, ContinuationToken: token }));
      for (const object of page.Contents ?? []) if (object.Key?.startsWith(prefix)) keys.push(object.Key);
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return keys;
  }

  /** Deletes leftover area objects directly (only keys with the area prefix); returns how many. */
  async function sweepObjects(): Promise<number> {
    const keys = await objectKeys();
    for (const key of keys) await storage().send(new DeleteObjectCommand({ Bucket: APPLICATIONS_BUCKET, Key: key }));
    return keys.length;
  }

  async function assertNothingStored(tag: string, label: string): Promise<void> {
    assert.equal((await applicationsOf(tag)).length, 0, `${label}: application records`);
    const cvs = await p().find({ collection: "application-cvs", where: { filename: { like: `${PREFIX}${tag}-` } }, depth: 0, pagination: false, overrideAccess: true });
    assert.equal(cvs.docs.filter((doc) => doc.filename?.startsWith(`${PREFIX}${tag}-`)).length, 0, `${label}: CV records`);
    assert.equal((await objectKeys(tag)).length, 0, `${label}: objects in the bucket`);
  }

  async function createOpportunity(name: string, status: "published" | "draft", enReady: boolean): Promise<void> {
    const record = await p().create({
      collection: "opportunities",
      locale: "id",
      data: { title: `${LABEL}id ${name}`, slug: slug(name, "id"), summary: `${LABEL}id ringkasan ${name}`, enReady, _status: status },
      draft: status === "draft",
      depth: 0,
      overrideAccess: true,
    });
    await p().update({
      collection: "opportunities",
      id: record.id,
      locale: "en",
      data: { title: `${LABEL}en ${name}`, slug: slug(name, "en"), summary: `${LABEL}en summary ${name}`, _status: status },
      draft: status === "draft",
      depth: 0,
      overrideAccess: true,
    });
    opportunities.set(name, record);
  }

  before(async (t) => {
    payload = await getTestPayload();
    const cms = readCmsEnv();
    if (!cms) throw new Error("CMS env missing");
    s3 = new S3Client(storageClientConfig(cms));
    hookNote(t, `cleanup at start removed ${formatCounts(await cleanupArea(payload, AREA))}; swept ${await sweepObjects()} objects`);
    await assertOwnerIntact(payload);
    await assertServerUp();
    originalOpen = await readApplicationsOpen(payload);
    await setApplicationsOpen(payload, true);

    const adminSecret = randomPassword();
    await p().create({ collection: "users", data: { email: ADMIN_EMAIL, password: adminSecret, role: "admin" }, overrideAccess: true });
    adminToken = await login(ADMIN_EMAIL, adminSecret);
    const editorSecret = randomPassword();
    await p().create({ collection: "users", data: { email: EDITOR_EMAIL, password: editorSecret, role: "editor" }, overrideAccess: true });
    editorToken = await login(EDITOR_EMAIL, editorSecret);

    await createOpportunity("open", "published", true);
    await createOpportunity("idonly", "published", false);
    await createOpportunity("draft", "draft", true);
  });

  after(async (t) => {
    try {
      if (payload) {
        hookNote(t, `cleanup at end removed ${formatCounts(await cleanupArea(payload, AREA))}; swept ${await sweepObjects()} objects`);
        if (originalOpen !== undefined) await setApplicationsOpen(payload, originalOpen);
        await assertOwnerIntact(payload);
        const left = await countLeftovers(payload, AREA);
        if (totalOf(left) !== 0) throw new Error(`fixtures left after cleanup: ${formatCounts(left)}`);
        const objects = await objectKeys();
        if (objects.length !== 0) throw new Error(`fixture-test-applications- objects left in ${APPLICATIONS_BUCKET}: ${objects.length}`);
        hookNote(t, `switch restored to ${originalOpen}; 0 records, 0 objects left`);
      }
    } finally {
      s3?.destroy();
      await closeTestPayload(payload);
    }
  });

  // ------------------------------------------------------------ storage
  test("JA0 the bucket applications exists and is private: the server key lists it, the anonymous public URL is not 200", async () => {
    const listed = await storage().send(new ListObjectsV2Command({ Bucket: APPLICATIONS_BUCKET, MaxKeys: 1 }));
    assert.equal(listed.$metadata.httpStatusCode, 200, "ListObjectsV2 with the server key");
    const appUrl = (process.env.APP_SUPABASE_URL ?? "").replace(/\/+$/, "");
    assert.ok(appUrl, "APP_SUPABASE_URL");
    const anonymous = await rawGet(`${appUrl}/storage/v1/object/public/${APPLICATIONS_BUCKET}/x`);
    assert.notEqual(anonymous.status, 200, `anonymous public object URL: HTTP ${anonymous.status}`);
  });

  // ------------------------------------------------------------ the endpoint
  test("JA1 a valid application (ID and EN): 303 sent; one record (status baru, consentAt now, the form's locale and position); the CV in the bucket applications under a fixture-test- key", async () => {
    for (const [tag, locale] of [
      ["ja1", "id"],
      ["ja1en", "en"],
    ] as const) {
      const before = Date.now();
      const answer = await post(applicationForm(tag, {}, locale));
      assertSeeOther(answer, `/${locale}/join/${slug("open", locale)}/apply?status=sent`, tag);
      const records = await applicationsOf(tag);
      assert.equal(records.length, 1, `${tag}: one record`);
      const record = records[0]!;
      assert.equal(record.status, "baru");
      assert.equal(record.submittedLocale, locale);
      assert.equal(typeof record.opportunity === "object" ? record.opportunity.id : record.opportunity, opportunity("open").id);
      const consent = Date.parse(record.consentAt);
      assert.ok(consent >= before - 1000 && consent <= Date.now() + 1000, `${tag}: consentAt is the server time`);
      assert.equal(record.fullName, `${LABEL}${tag}`);
      assert.equal(record.portfolioUrl ?? null, null);
      const cv = record.cv as ApplicationCv;
      assert.equal(typeof cv, "object", `${tag}: CV populated for the Local API with overrideAccess`);
      assert.match(cv.filename ?? "", new RegExp(`^${PREFIX}${tag}-[0-9a-f]{24}\\.pdf$`), `${tag}: object key`);
      assert.equal(cv.mimeType, "application/pdf");
      assert.equal(cv.status, "ready");
      assert.equal(cv.prefix ?? "", "", `${tag}: no prefix`);
      const head = await storage().send(new HeadObjectCommand({ Bucket: APPLICATIONS_BUCKET, Key: cv.filename as string }));
      assert.equal(head.$metadata.httpStatusCode, 200, `${tag}: object in ${APPLICATIONS_BUCKET}`);
      const object = await storage().send(new GetObjectCommand({ Bucket: APPLICATIONS_BUCKET, Key: cv.filename as string }));
      const stored = Buffer.from(await (object.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray());
      assert.equal(stored.subarray(0, 5).toString("latin1"), "%PDF-", `${tag}: stored bytes are the PDF`);
      assert.deepEqual(await objectKeys(tag), [cv.filename], `${tag}: exactly one object`);
    }
  });

  test("JA14 client-sent status and consentAt are ignored: the record is still baru with the server's consent time", async () => {
    const before = Date.now();
    const answer = await post(applicationForm("ja14", { status: "diterima", consentAt: "2000-01-01T00:00:00.000Z" }));
    assertSeeOther(answer, `/id/join/${slug("open", "id")}/apply?status=sent`, "ja14");
    const [record] = await applicationsOf("ja14");
    assert.ok(record, "record stored");
    assert.equal(record.status, "baru");
    assert.ok(Date.parse(record.consentAt) >= before - 1000, "consentAt is not the client's value");
  });

  test("JA2 a filled honeypot: 303 sent (the same answer as a real send) and nothing is stored", async () => {
    for (const website of ["https://spam.example", " x "]) {
      const answer = await post(applicationForm("ja2", { website }));
      assertSeeOther(answer, `/id/join/${slug("open", "id")}/apply?status=sent`, `honeypot ${website}`);
    }
    await assertNothingStored("ja2", "honeypot");
  });

  test("JA3 the switch is off: 303 closed and nothing is stored; on again: accepted", async () => {
    await setApplicationsOpen(p(), false);
    try {
      for (const locale of ["id", "en"] as const) {
        const answer = await post(applicationForm("ja3", {}, locale));
        assertSeeOther(answer, `/${locale}/join/${slug("open", locale)}/apply?status=closed`, `closed ${locale}`);
      }
      await assertNothingStored("ja3", "switch off");
    } finally {
      await setApplicationsOpen(p(), true);
    }
    const open = await post(applicationForm("ja3"));
    assertSeeOther(open, `/id/join/${slug("open", "id")}/apply?status=sent`, "switch on again");
    assert.equal((await applicationsOf("ja3")).length, 1);
  });

  test("JA4 a POST without a same-origin Origin (none, foreign, null, other port): 403 Forbidden and nothing is stored", async () => {
    const port = new URL(BASE_URL).port || "80";
    for (const [label, headers] of [
      ["no Origin", {}],
      ["foreign Origin", { Origin: "https://evil.example" }],
      ["Origin null", { Origin: "null" }],
      ["other port", { Origin: `http://localhost:${Number(port) + 1}` }],
      ["ftp scheme on the same host", { Origin: ORIGIN.replace(/^http:/, "ftp:") }],
    ] as const) {
      const answer = await post(applicationForm("ja4"), headers as Record<string, string>);
      assert.equal(answer.status, 403, `${label}: HTTP ${answer.status}`);
      assert.equal(answer.body, "Forbidden", `${label}: body`);
      assert.equal(answer.location, "", `${label}: Location`);
      assertPrivate(answer, label);
    }
    await assertNothingStored("ja4", "Origin");
  });

  test("JA5 CV refused: missing, text instead of a file, 2 MB + 1 byte, renamed non-PDF, wrong type, body over the limit; too large to read or no Content-Length: /id/join; nothing is stored", async () => {
    const back = `/id/join/${slug("open", "id")}/apply?status=invalid&fields=cv`;
    const bigPdf = Buffer.alloc(APPLICATION_CV_MAX_BYTES + 1, 0x20);
    bigPdf.write("%PDF-1.4\n", 0, "latin1");
    const cases: Array<[string, Fields]> = [
      ["missing", { cv: null }],
      ["text instead of a file", { cv: "%PDF-1.4" }],
      ["2 MB + 1 byte", { cv: fileOf(bigPdf, cvName("ja5")) }],
      ["renamed text file", { cv: fileOf(Buffer.from(`${LABEL}not a pdf\n`.repeat(20)), cvName("ja5")) }],
      ["renamed zip", { cv: fileOf(Buffer.from("PK\u0003\u0004 [FIXTURE] zip", "latin1"), cvName("ja5")) }],
      ["text/plain", { cv: fileOf(fixturePdf("applications ja5 plain"), cvName("ja5"), "text/plain") }],
      ["body over MAX_BODY_BYTES (small CV, large extra field)", { padding: "x".repeat(MAX_BODY_BYTES) }],
    ];
    for (const [label, overrides] of cases) {
      const answer = await post(applicationForm("ja5", overrides));
      assertSeeOther(answer, back, label);
    }
    const huge = await post(applicationForm("ja5", { padding: "x".repeat(MAX_READ_BYTES) }));
    assertSeeOther(huge, "/id/join", "body over MAX_READ_BYTES");
    const encoded = new Response(applicationForm("ja5"));
    const chunked = await post(encoded.body as ReadableStream<Uint8Array>, { Origin: ORIGIN, "Content-Type": encoded.headers.get("content-type") as string }, { duplex: "half" } as RequestInit);
    assertSeeOther(chunked, "/id/join", "no Content-Length (chunked)");
    await assertNothingStored("ja5", "CV refused");
  });

  test("JA6 each invalid field is listed in fields= (only known keys, form order) and nothing is stored", async () => {
    const back = (fields: string) => `/id/join/${slug("open", "id")}/apply?status=invalid&fields=${fields}`;
    const cases: Array<[Fields, string]> = [
      [{ email: "budi@" }, "email"],
      [{ phone: "abc" }, "phone"],
      [{ fullName: "" }, "fullName"],
      [{ city: "a".repeat(81) }, "city"],
      [{ currentStatus: "intern" }, "currentStatus"],
      [{ motivation: "a".repeat(1501) }, "motivation"],
      [{ availableFrom: "2001-01-01" }, "availableFrom"],
      [{ availabilityDuration: null }, "availabilityDuration"],
      [{ portfolioUrl: "http://example.invalid/budi" }, "portfolioUrl"],
      [{ consent: null }, "consent"],
      [{ email: "x", consent: "yes", cv: null, phone: "1" }, "email,phone,cv,consent"],
    ];
    for (const [overrides, fields] of cases) {
      const answer = await post(applicationForm("ja6", overrides));
      assertSeeOther(answer, back(fields), `invalid ${fields}`);
    }
    await assertNothingStored("ja6", "invalid fields");
  });

  test("JA7 a position visitors cannot see in that locale (draft, EN box unchecked, unknown, invalid id): 303 to the Join index; an unknown locale: 404; nothing is stored", async () => {
    const cases: Array<[string, Locale | "fr", string | null, string | number]> = [
      ["draft (id)", "id", String(opportunity("draft").id), 303],
      ["draft (en)", "en", String(opportunity("draft").id), 303],
      ["EN box unchecked (en)", "en", String(opportunity("idonly").id), 303],
      ["unknown id", "id", UNKNOWN_ID, 303],
      ["invalid id", "en", "abc", 303],
      ["no id", "id", null, 303],
      ["unknown locale", "fr", String(opportunity("open").id), 404],
    ];
    for (const [label, locale, id, expected] of cases) {
      const answer = await post(applicationForm("ja7", { locale, opportunity: id }, "id"));
      if (expected === 404) {
        assert.equal(answer.status, 404, `${label}: HTTP ${answer.status}`);
        assertPrivate(answer, label);
      } else {
        assertSeeOther(answer, `/${locale}/join`, label);
      }
    }
    // The ID-only position still takes applications in Indonesian.
    const idOnly = await post(applicationForm("ja7id", { opportunity: String(opportunity("idonly").id) }));
    assertSeeOther(idOnly, `/id/join/${slug("idonly", "id")}/apply?status=sent`, "ID-only position in Indonesian");
    await assertNothingStored("ja7", "invisible position");
  });

  // ------------------------------------------------------------ Admin-only records
  test("JA8 anonymous REST and GraphQL: no read, list, create or file of applications and CVs", async () => {
    const [record] = await applicationsOf("ja1");
    assert.ok(record, "JA1 record");
    const cv = record.cv as ApplicationCv;
    for (const path of [
      "/api/applications",
      `/api/applications/${record.id}`,
      "/api/applications?where[email][like]=fixture",
      "/api/application-cvs",
      `/api/application-cvs/${cv.id}`,
    ]) {
      const result = await rest("GET", path);
      assert.equal(result.status, 403, `anonymous GET ${path}: ${restFact(result)}`);
      assert.equal(JSON.stringify(result.body).includes(EMAIL_DOMAIN_MARK), false, `anonymous GET ${path}: no applicant data`);
    }
    const created = await rest("POST", "/api/applications", { body: { fullName: `${LABEL}rest`, email: email("ja8"), status: "diterima" } });
    assert.equal(created.status, 403, `anonymous POST /api/applications: ${restFact(created)}`);
    const updated = await rest("PATCH", `/api/applications/${record.id}`, { body: { status: "diterima" } });
    assert.equal(updated.status >= 400, true, `anonymous PATCH: ${restFact(updated)}`);
    const deleted = await rest("DELETE", `/api/applications/${record.id}`);
    assert.equal(deleted.status >= 400, true, `anonymous DELETE: ${restFact(deleted)}`);
    const upload = new FormData();
    upload.append("file", fileOf(fixturePdf("applications ja8"), cvName("ja8")));
    const cvPost = await fetch(`${BASE_URL}/api/application-cvs`, { method: "POST", body: upload, headers: { Origin: ORIGIN }, redirect: "manual" });
    await cvPost.arrayBuffer();
    assert.equal(cvPost.status, 403, `anonymous POST /api/application-cvs: HTTP ${cvPost.status}`);
    const file = await rawGet(`${BASE_URL}/api/application-cvs/file/${encodeURIComponent(cv.filename as string)}`);
    assert.equal(file.status >= 400, true, `anonymous /file/<name>: HTTP ${file.status}`);
    assert.equal(file.headers.get("location"), null, "anonymous /file/<name>: Location");
    assert.equal(file.bytes.includes(Buffer.from("%PDF-")), false, "anonymous /file/<name>: PDF bytes");
    const graphql = await rest("POST", "/api/graphql", { body: { query: "{ Applications { docs { email } } }" } });
    assert.equal(graphql.status >= 400, true, `GraphQL: ${restFact(graphql)}`);
    assert.equal(JSON.stringify(graphql.body).includes(EMAIL_DOMAIN_MARK), false, "GraphQL: no applicant data");
    await assertNothingStored("ja8", "anonymous REST writes");
  });

  test("JA9 Editor REST: 403 on applications and CVs (read, update, delete); Admin: reads them and sets the status, but cannot create one", async () => {
    const [record] = await applicationsOf("ja1");
    assert.ok(record, "JA1 record");
    const cv = record.cv as ApplicationCv;
    for (const path of ["/api/applications", `/api/applications/${record.id}`, "/api/application-cvs", `/api/application-cvs/${cv.id}`]) {
      const result = await rest("GET", path, { token: editor() });
      assert.equal(result.status, 403, `Editor GET ${path}: ${restFact(result)}`);
      assert.equal(JSON.stringify(result.body).includes(EMAIL_DOMAIN_MARK), false, `Editor GET ${path}: no applicant data`);
    }
    const editorPatch = await rest("PATCH", `/api/applications/${record.id}`, { token: editor(), body: { status: "diterima" } });
    assert.equal(editorPatch.status >= 400, true, `Editor PATCH: ${restFact(editorPatch)}`);
    const editorDelete = await rest("DELETE", `/api/applications/${record.id}`, { token: editor() });
    assert.equal(editorDelete.status >= 400, true, `Editor DELETE: ${restFact(editorDelete)}`);

    const list = await rest("GET", `/api/applications?where[email][equals]=${encodeURIComponent(email("ja1"))}&depth=0`, { token: admin() });
    assert.equal(list.status, 200, `Admin GET /api/applications: ${restFact(list)}`);
    assert.equal((list.body.docs as unknown[]).length, 1, "Admin sees the application");
    const cvRead = await rest("GET", `/api/application-cvs/${cv.id}`, { token: admin() });
    assert.equal(cvRead.status, 200, `Admin GET CV: ${restFact(cvRead)}`);
    const patch = await rest("PATCH", `/api/applications/${record.id}`, { token: admin(), body: { status: "ditinjau" } });
    assert.equal(patch.status, 200, `Admin PATCH status: ${restFact(patch)}`);
    assert.equal((await p().findByID({ collection: "applications", id: record.id, depth: 0, overrideAccess: true })).status, "ditinjau");
    const adminCreate = await rest("POST", "/api/applications", { token: admin(), body: { fullName: `${LABEL}admin`, email: email("ja9") } });
    assert.equal(adminCreate.status, 403, `Admin POST /api/applications: ${restFact(adminCreate)}`);
    assert.equal((await applicationsOf("ja9")).length, 0);
  });

  test("JA10 the anonymous Local API (as public code reads) cannot read applications or CVs", async () => {
    for (const collection of ["applications", "application-cvs"] as const) {
      await assert.rejects(
        async () => p().find({ collection, depth: 0, pagination: false, overrideAccess: false }),
        (error: unknown) => error instanceof Error && error.name === "Forbidden",
        `${collection}: anonymous Local API find`,
      );
    }
  });

  // ------------------------------------------------------------ the staff CV link
  test("JA11 Admin opens a CV through /api/application-cvs/file/<name>: 302 to a 60 s signed URL of the bucket applications that serves the PDF; Editor and anonymous do not", async () => {
    const [record] = await applicationsOf("ja1");
    assert.ok(record, "JA1 record");
    const key = (record.cv as ApplicationCv).filename as string;
    const path = `${BASE_URL}/api/application-cvs/file/${encodeURIComponent(key)}`;
    const staff = await rawGet(path, { Authorization: `JWT ${admin()}` });
    assert.equal(staff.status, 302, `Admin /file/<name>: HTTP ${staff.status}`);
    const location = staff.headers.get("location");
    assert.deepEqual(signedUrlFacts(location, key), { storageHost: true, bucketPath: true, ttl60: true }, "Admin signed URL");
    const signed = await rawGet(location as string);
    assert.equal(signed.status, 200, `signed GET: HTTP ${signed.status}`);
    assert.equal(signed.bytes.subarray(0, 5).toString("latin1"), "%PDF-", "signed GET serves the PDF");
    for (const [label, headers] of [
      ["Editor", { Authorization: `JWT ${editor()}` }],
      ["anonymous", {}],
    ] as const) {
      const denied = await rawGet(path, headers);
      assert.equal(denied.status === 403 || denied.status === 404, true, `${label} /file/<name>: HTTP ${denied.status}`);
      assert.equal(denied.headers.get("location"), null, `${label}: Location`);
      assert.equal(denied.bytes.includes(Buffer.from("%PDF-")), false, `${label}: PDF bytes`);
    }
  });

  test("JA12 direct storage URLs of a CV are not readable: public object URL, unauthenticated object URL, unsigned S3 URL", async () => {
    const [record] = await applicationsOf("ja1");
    assert.ok(record, "JA1 record");
    const key = encodeURIComponent((record.cv as ApplicationCv).filename as string);
    const appUrl = (process.env.APP_SUPABASE_URL ?? "").replace(/\/+$/, "");
    const ref = new URL(appUrl).hostname.split(".")[0];
    for (const [label, url] of [
      ["public object URL", `${appUrl}/storage/v1/object/public/${APPLICATIONS_BUCKET}/${key}`],
      ["object URL without auth", `${appUrl}/storage/v1/object/${APPLICATIONS_BUCKET}/${key}`],
      ["unsigned S3 URL", `https://${ref}.storage.supabase.co/storage/v1/s3/${APPLICATIONS_BUCKET}/${key}`],
    ] as const) {
      const result = await rawGet(url);
      assert.equal(result.status === 200 || result.status === 206, false, `${label}: HTTP ${result.status}`);
      assert.equal(result.bytes.includes(Buffer.from("%PDF-")), false, `${label}: PDF bytes`);
    }
  });

  // ------------------------------------------------------------ backup (Owner answer 5)
  test("JA15 ops:backup copies the bucket applications (only the ja1 fixture- key listed) with its SHA-256, and the restore-test checks accept the copy and catch a changed file and a CV record without a file", async () => {
    const [record] = await applicationsOf("ja1");
    assert.ok(record, "JA1 record");
    const cv = record.cv as ApplicationCv;
    const key = cvObjectKey(cv.prefix ?? null, cv.filename as string);
    const dest = mkdtempSync(path.join(tmpdir(), "mahira-ja15-"));
    try {
      const set = await copyBuckets(storage(), dest, `${PREFIX}ja1-`);
      assert.equal(set.buckets[APPLICATIONS_BUCKET], 1, "applications: one object under the ja1 prefix");
      assert.equal(set.buckets.media, 0, "media: nothing under the fixture prefix");
      assert.equal(set.buckets["publication-files"], 0, "publication-files: nothing under the fixture prefix");
      assert.deepEqual(missingBucketProblems(set.buckets), [], "every required bucket found");
      assert.equal(set.objects.length, 1);
      const [entry] = set.objects;
      assert.equal(entry.bucket, APPLICATIONS_BUCKET);
      assert.equal(entry.key === key, true, "the copied key is the CV record's key");
      const object = await storage().send(new GetObjectCommand({ Bucket: APPLICATIONS_BUCKET, Key: key }));
      const stored = Buffer.from(await (object.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray());
      assert.equal(entry.sha256, createHash("sha256").update(stored).digest("hex"), "manifest SHA-256 = stored object");
      assert.equal(entry.size, stored.length);
      assert.equal(createHash("sha256").update(readFileSync(path.join(dest, entry.file))).digest("hex"), entry.sha256, "copied file = stored object");
      assert.deepEqual(verifyBackupObjects(set, dest), { failures: [], verified: { [APPLICATIONS_BUCKET]: 1 } }, "restore-test object check");
      assert.equal(cvRecordsWithoutObject(set, [key]), 0, "restore-test CV check");
      writeFileSync(path.join(dest, entry.file), Buffer.concat([stored, Buffer.from("x")]));
      assert.equal(verifyBackupObjects(set, dest).failures.length, 1, "a changed CV file fails the object check");
      assert.equal(cvRecordsWithoutObject({ ...set, objects: [] }, [key]), 1, "a CV record without a file fails the CV check");
    } finally {
      rmSync(dest, { recursive: true, force: true });
    }
  });

  // ------------------------------------------------------------ log
  test("JA13 one log line per request, {event, result} only, for every outcome; no name, email, file name or object key anywhere in the server log", async () => {
    const file = process.env.TEST_SERVER_LOG as string;
    const mark = serverLogMark();
    const cases: Array<[string, () => Promise<Answer>, string]> = [
      ["forbidden", () => post(applicationForm("ja13"), {}), "forbidden"],
      ["unavailable", () => post(applicationForm("ja13", { opportunity: UNKNOWN_ID })), "unavailable"],
      ["honeypot", () => post(applicationForm("ja13", { website: "spam" })), "honeypot"],
      ["invalid", () => post(applicationForm("ja13", { email: "nope" })), "invalid"],
      ["sent", () => post(applicationForm("ja13")), "sent"],
    ];
    for (const [, send] of cases) await send();
    await setApplicationsOpen(p(), false);
    try {
      await post(applicationForm("ja13b"));
    } finally {
      await setApplicationsOpen(p(), true);
    }
    const entries = await downloadLogLinesSince(mark, "join-application", cases.length + 1);
    for (const entry of entries) assert.deepEqual(Object.keys(entry), ["event", "result"], "log keys");
    assert.deepEqual(
      entries.map((entry) => entry.result),
      [...cases.map(([, , result]) => result), "closed"],
      "one line per request, in order",
    );
    const text = readFileSync(file).subarray(mark).toString("utf8");
    const [stored] = await applicationsOf("ja13");
    assert.ok(stored, "ja13 stored");
    const key = (stored.cv as ApplicationCv).filename as string;
    for (const [index, value] of [email("ja13"), `${LABEL}ja13`, cvName("ja13"), key, "+62 812-3456-7890", EMAIL_DOMAIN_MARK].entries()) {
      assert.equal(text.includes(value), false, `forbidden value #${index} in the server log`);
    }
  });
});

