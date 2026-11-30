import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { APIError, ValidationError } from "payload";
import type {
  Access,
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionConfig,
  Field,
  FieldAccess,
  Payload,
  PayloadRequest,
} from "payload";

import { S3Client } from "@aws-sdk/client-s3";

import { findLivePublicationOfFile, findPublicFile } from "../../lib/cms/publication-file-query";
import { FileStorageError, signedFileUrl } from "../../lib/cms/publication-file-storage";
import { requiredLevel } from "../../lib/access/evaluator";
import { publicFiles, toPublicationDetail, type PublicationDetailDoc } from "../../lib/publications/detail-view";
import { stricterAccess, type AccessLevel } from "../../lib/publications/file-access";
import {
  attachmentDisposition,
  DOWNLOAD_HEADERS,
  downloadLogLine,
  downloadLogResult,
  downloadPath,
  downloadResponse,
  parseFileId,
} from "../../lib/publications/file-download";
import { publicAccessLevels, publicFileRead, publicPublicationRead } from "../../payload/access/public-read";
import { PublicationFiles } from "../../payload/collections/PublicationFiles";
import { Publications } from "../../payload/collections/Publications";
import { SHARED_FIELDS } from "../../payload/hooks/enforce-shared-fields";
import { refuseFileOfAnotherPublication } from "../../payload/hooks/one-publication-per-file";
import {
  PUBLICATION_FILE_MAX_BYTES,
  refuseLiveFileDelete,
  refuseLiveFileReplacement,
  refuseOversizedFile,
  setFileStatus,
} from "../../payload/hooks/publication-files";
import { storageClientConfig } from "../../payload/storage";
import { withAccounts } from "../helpers/auth-env";
import { fakeReq, fakeUser } from "../helpers/fake-req";

/**
 * Publication files and public downloads (M3-08, DECISIONS §2.14). No
 * database, no env: effective access (FU1, FU2), the detail panel filter
 * (FU3), the download queries (FU4), the route's id and answers (FU5, FU6),
 * the collection and field configuration (FU7), the hooks with a fake
 * `req.payload` (FU8, FU9), the attachment header (FU10) and the signed GET,
 * signed offline with fake keys (FU11). The DB and storage behaviour is
 * covered by tests/integration/publication-files.test.ts (DL1–DL13).
 */
const LEVELS: AccessLevel[] = ["public", "registered", "subscriber"];

type Args = Record<string, unknown>;

function recordingFind(docs: unknown[]): { payload: Pick<Payload, "find">; calls: Args[] } {
  const calls: Args[] = [];
  const find = async (args: Args) => {
    calls.push(args);
    return { docs };
  };
  return { payload: { find } as unknown as Pick<Payload, "find">, calls };
}

/** A fake `req` whose payload.count / countVersions record their arguments and return the given totals. */
function countingReq(records: number, versions = 0, user = fakeUser("editor", 2)) {
  const calls: { method: string; args: Args }[] = [];
  const payload = {
    count: async (args: Args) => {
      calls.push({ method: "count", args });
      return { totalDocs: records };
    },
    countVersions: async (args: Args) => {
      calls.push({ method: "countVersions", args });
      return { totalDocs: versions };
    },
  };
  return { req: fakeReq({ user, payloadAPI: "local", payload }), calls };
}

function file(overrides: Record<string, unknown> = {}) {
  return {
    id: 11,
    label: "Laporan lengkap",
    kind: "full_document",
    language: "id",
    accessLevel: "public",
    status: "ready",
    filesize: 1_234_567,
    mimeType: "application/pdf",
    ...overrides,
  };
}

function detailDoc(overrides: Partial<PublicationDetailDoc> = {}): PublicationDetailDoc {
  return { id: 7, slug: "pub", title: "Judul", summary: "Ringkasan.", accessLevel: "public", publishedAt: null, ...overrides };
}

async function runAccess(access: Access | undefined, req: PayloadRequest): Promise<unknown> {
  assert.equal(typeof access, "function", "access function must be defined");
  return (access as Access)({ req } as Parameters<Access>[0]);
}

function fieldOf(collection: CollectionConfig, name: string): Field & Record<string, unknown> {
  const field = collection.fields.find((candidate) => "name" in candidate && candidate.name === name);
  assert.ok(field, `field ${name} exists`);
  return field as Field & Record<string, unknown>;
}

/** An uploaded file on the fake request, as `req.file` (only `size` is read). */
function attachFile(req: PayloadRequest, size: number): void {
  (req as unknown as { file: { size: number } }).file = { size };
}

const beforeChangeArgs = (args: Args) => args as unknown as Parameters<CollectionBeforeChangeHook>[0];
const beforeDeleteArgs = (args: Args) => args as unknown as Parameters<CollectionBeforeDeleteHook>[0];

describe("lib/publications/file-access.ts", () => {
  test("FU1 stricterAccess: the stricter of publication and file (3×3); an unknown value gives subscriber", () => {
    const expected: Record<AccessLevel, Record<AccessLevel, AccessLevel>> = {
      public: { public: "public", registered: "registered", subscriber: "subscriber" },
      registered: { public: "registered", registered: "registered", subscriber: "subscriber" },
      subscriber: { public: "subscriber", registered: "subscriber", subscriber: "subscriber" },
    };
    for (const publication of LEVELS) {
      for (const level of LEVELS) {
        assert.equal(stricterAccess(publication, level), expected[publication][level], `publication ${publication}, file ${level}`);
      }
    }
    for (const unknown of [undefined, null, "", "Public", "admin", 0]) {
      assert.equal(stricterAccess("public", unknown), "subscriber", `file ${String(unknown)}`);
      assert.equal(stricterAccess(unknown, "public"), "subscriber", `publication ${String(unknown)}`);
    }
  });

  test("FU2 requiredLevel with accounts off (the M3-08 rule): ready + PDF + stricter level public only", () => {
    const off = { accountsEnabled: false };
    assert.equal(requiredLevel("public", file(), off), "public");
    assert.equal(requiredLevel("registered", file(), off), null, "registered publication, public file (looser file has no effect)");
    assert.equal(requiredLevel("subscriber", file(), off), null);
    assert.equal(requiredLevel("public", file({ accessLevel: "registered" }), off), null);
    assert.equal(requiredLevel("public", file({ accessLevel: "subscriber" }), off), null);
    for (const status of ["pending", "failed", "quarantined", "archived", undefined, "READY"]) {
      assert.equal(requiredLevel("public", file({ status }), off), null, `status ${String(status)}`);
    }
    for (const mimeType of ["application/octet-stream", "image/png", undefined, "application/PDF"]) {
      assert.equal(requiredLevel("public", file({ mimeType }), off), null, `mimeType ${String(mimeType)}`);
    }
    assert.equal(requiredLevel(undefined, file(), off), null, "missing publication level");
  });
});

describe("lib/publications/detail-view.ts files", () => {
  test("FU3 publicFiles: populated ready PDFs with a download now in stored order (registered locked only with accounts on, never subscriber); ids, not ready and incomplete dropped; no storage keys", async () => {
    const files = [
      file({ id: 3, label: "Ringkasan", kind: "preview" }),
      42,
      null,
      file({ id: 4, accessLevel: "registered" }),
      file({ id: 5, accessLevel: "subscriber" }),
      file({ id: 6, status: "pending" }),
      file({ id: 7, mimeType: "image/png" }),
      file({ id: 8, label: "  " }),
      file({ id: 9, kind: "cover" }),
      file({ id: 10, language: "fr" }),
      file({ id: 12, filesize: null }),
      file({ id: 1, label: " Lampiran ", kind: "appendix", language: "en", filesize: 0 }),
    ];
    const ringkasan = { id: 3, label: "Ringkasan", kind: "preview", language: "id", sizeBytes: 1_234_567, downloadPath: "/api/files/3/download" };
    const lampiran = { id: 1, label: "Lampiran", kind: "appendix", language: "en", sizeBytes: 0, downloadPath: "/api/files/1/download" };
    const terdaftar = { id: 4, label: "Laporan lengkap", kind: "full_document", language: "id", sizeBytes: 1_234_567, downloadPath: "/api/files/4/download" };

    const off = publicFiles("public", files, false);
    assert.deepEqual(off, [
      { ...ringkasan, access: "public" },
      { ...lampiran, access: "public" },
    ], "accounts off: public files only (M3-08)");
    const on = publicFiles("public", files, true);
    assert.deepEqual(on, [
      { ...ringkasan, access: "public" },
      { ...terdaftar, access: "registered" },
      { ...lampiran, access: "public" },
    ], "accounts on: the registered file locked, the subscriber file dropped");
    for (const item of [...off, ...on]) {
      assert.deepEqual(Object.keys(item).sort(), ["access", "downloadPath", "id", "kind", "label", "language", "sizeBytes"], "no url, filename, prefix, _objectKey");
    }
    assert.deepEqual(publicFiles("registered", files, false), [], "registered publication, accounts off: no file");
    assert.deepEqual(
      publicFiles("registered", files, true).map((item) => [item.id, item.access]),
      [[3, "registered"], [4, "registered"], [1, "registered"]],
      "registered publication, accounts on: every non-subscriber file locked (stricter level)",
    );
    assert.deepEqual(publicFiles("subscriber", files, true), [], "subscriber publication: no file before M7");
    assert.deepEqual(publicFiles("public", null, true), []);
    assert.deepEqual(publicFiles("public", files).map((item) => item.id), [3, 1], "default: accounts off in the unit env");
    await withAccounts(true, () => {
      assert.deepEqual(publicFiles("public", files).map((item) => item.id), [3, 4, 1], "default follows the account gate");
    });

    const detail = toPublicationDetail(detailDoc({ files: [file({ id: 3 }), 99] }), "id");
    assert.deepEqual(detail.files.map((item) => item.id), [3]);
    assert.deepEqual(toPublicationDetail(detailDoc(), "en").files, [], "no files: empty list (no panel)");
    const stored = { url: "https://x.storage.supabase.co/a", filename: "a.pdf", prefix: "p", _objectKey: "k" };
    await withAccounts(true, () => {
      const serialized = JSON.stringify(
        toPublicationDetail(detailDoc({ files: [file({ id: 3, ...stored }), file({ id: 4, accessLevel: "registered", ...stored })] }), "id"),
      );
      assert.equal(serialized.includes('"access":"registered"'), true, "the registered file is in the view model");
      for (const key of ["storage.supabase.co", "a.pdf", "_objectKey", '"prefix"', '"url"']) {
        assert.equal(serialized.includes(key), false, `${key} in the view model`);
      }
    });
  });
});

describe("lib/cms/publication-file-query.ts", () => {
  test("FU4 findPublicFile and findLivePublicationOfFile: anonymous, access on, live version only, no fallback", async () => {
    const files = recordingFind([{ id: 5, filename: "a.pdf" }]);
    assert.deepEqual(await findPublicFile(files.payload, 5), { id: 5, filename: "a.pdf" });
    const [fileArgs] = files.calls;
    assert.ok(fileArgs);
    assert.equal(fileArgs.collection, "publication-files");
    assert.deepEqual(fileArgs.where, { id: { equals: 5 } });
    assert.equal(fileArgs.limit, 1);
    assert.equal(fileArgs.depth, 0);
    assert.equal(fileArgs.overrideAccess, false);
    assert.equal(fileArgs.fallbackLocale, false);
    assert.equal("user" in fileArgs, false, "no user");
    assert.equal("draft" in fileArgs, false, "files have no drafts");
    assert.deepEqual(Object.keys(fileArgs.select as Args).sort(), ["_objectKey", "accessLevel", "filename", "mimeType", "prefix", "status"]);

    const pubs = recordingFind([{ id: 9, accessLevel: "public", locale: "id", slug: "a" }]);
    assert.deepEqual(await findLivePublicationOfFile(pubs.payload, 5), { id: 9, accessLevel: "public", locale: "id", slug: "a" });
    const [pubArgs] = pubs.calls;
    assert.ok(pubArgs);
    assert.equal(pubArgs.collection, "publications");
    assert.deepEqual(pubArgs.where, { files: { equals: 5 } });
    assert.equal(pubArgs.draft, false, "main table = live version");
    assert.equal(pubArgs.overrideAccess, false);
    assert.equal(pubArgs.fallbackLocale, false);
    assert.equal(pubArgs.limit, 1);
    assert.equal("user" in pubArgs, false, "no user");
    assert.deepEqual(pubArgs.select, { accessLevel: true, locale: true, slug: true }, "level, and locale + slug for the login return path (M5-04)");

    assert.equal(await findPublicFile(recordingFind([]).payload, 5), null);
    assert.equal(await findLivePublicationOfFile(recordingFind([]).payload, 5), null);
  });
});

describe("lib/publications/file-download.ts", () => {
  test("FU5 parseFileId: positive integer ids in the Postgres integer range only", () => {
    assert.equal(parseFileId("1"), 1);
    assert.equal(parseFileId("2147483647"), 2_147_483_647);
    for (const invalid of ["0", "-1", "1e3", "abc", "01", "1.5", " 1", "1 ", "", "2147483648", "12345678901", "0x10"]) {
      assert.equal(parseFileId(invalid), null, `"${invalid}"`);
    }
    assert.equal(parseFileId(null), null);
    assert.equal(parseFileId(undefined), null);
    assert.equal(downloadPath(42), "/api/files/42/download");
  });

  test("FU6 downloadResponse: 307 + Location, 303 to login on the request origin (M5-04), 404, 503, always no-store + noindex; FileStorageError says nothing", async () => {
    const url = "https://ref.storage.supabase.co/storage/v1/s3/publication-files/a.pdf?X-Amz-Expires=60";
    const redirect = downloadResponse({ kind: "redirect", url });
    assert.equal(redirect.status, 307);
    assert.equal(redirect.headers.get("location"), url);
    assert.equal(await redirect.text(), "", "the URL is only in Location");
    const login = downloadResponse({ kind: "login", location: "/id/login?next=%2Fid%2Fpublications%2Fa" }, "https://preview.example/api/files/4/download");
    assert.equal(login.status, 303);
    assert.equal(login.headers.get("location"), "https://preview.example/id/login?next=%2Fid%2Fpublications%2Fa");
    assert.equal(await login.text(), "");
    const notFound = downloadResponse({ kind: "not-found" });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.headers.get("location"), null);
    assert.equal(await notFound.text(), "Not Found");
    const unavailable = downloadResponse({ kind: "unavailable" });
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get("location"), null);
    for (const response of [redirect, login, notFound, unavailable]) {
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("x-robots-tag"), "noindex");
    }
    assert.deepEqual(DOWNLOAD_HEADERS, { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
    const error = new FileStorageError();
    assert.equal(error.name, "FileStorageError");
    assert.equal(error.message, "File URL could not be signed");
    assert.equal(error.cause, undefined);
  });

  // M4-02 (FR-026 as narrowed by DECISIONS §2.22 decision 10; toolkit route
  // by the Owner's answer 5): the routes' one log line. The lines the server
  // writes are checked in the integration areas downloads (DL14), registered
  // (RF10) and toolkits (TK12).
  test("FU12 downloadLogLine and downloadLogResult: JSON with exactly event, fileId, level, result; 404 is denied only with a known level; nothing else", () => {
    const line = downloadLogLine("file-download", 4, "public", "allowed");
    assert.equal(line, '{"event":"file-download","fileId":4,"level":"public","result":"allowed"}');
    assert.deepEqual(Object.keys(JSON.parse(line) as object), ["event", "fileId", "level", "result"]);
    assert.equal(
      downloadLogLine("toolkit-download", null, null, "not-found"),
      '{"event":"toolkit-download","fileId":null,"level":null,"result":"not-found"}',
      "an invalid id is logged as null",
    );
    const cases: Array<[Parameters<typeof downloadLogResult>[0], "public" | "registered" | null, string]> = [
      [{ kind: "redirect", url: "https://ref.storage.supabase.co/x?X-Amz-Signature=s" }, "public", "allowed"],
      [{ kind: "redirect", url: "https://ref.storage.supabase.co/x?X-Amz-Signature=s" }, "registered", "allowed"],
      [{ kind: "login", location: "/id/login?next=%2Fid%2Fpublications%2Fa" }, "registered", "login"],
      [{ kind: "not-found" }, "registered", "denied"],
      [{ kind: "not-found" }, null, "not-found"],
      [{ kind: "unavailable" }, null, "unavailable"],
    ];
    for (const [outcome, level, expected] of cases) {
      const result = downloadLogResult(outcome, level);
      assert.equal(result, expected, `${outcome.kind} with level ${String(level)}`);
      const text = downloadLogLine("file-download", 7, level, result);
      for (const forbidden of ["http", "X-Amz", "supabase", "login?next", "@", "url", "location", "user", "ip"]) {
        assert.equal(text.includes(forbidden), false, `${outcome.kind}: "${forbidden}" in the log line`);
      }
    }
  });
});

describe("attachment downloads (lib/publications/file-download.ts, lib/cms/publication-file-storage.ts)", () => {
  /** The Owner's Preview file name (2026-11-16): spaces, ASCII only. */
  const OWNER_NAME = "Dokumen untuk testing upload file publikasi.pdf";
  const FAKE_SECRET = "test-secret-access-key";
  /** Fake CMS env: signing runs offline, so no request reaches storage. */
  const fakeS3 = () =>
    new S3Client(
      storageClientConfig({
        PAYLOAD_SECRET: "test-payload-secret",
        CMS_SUPABASE_DATABASE_URI: "postgres://test@127.0.0.1:1/test",
        APP_SUPABASE_URL: "https://abcref.supabase.co/",
        APP_SUPABASE_S3_ACCESS_KEY_ID: "test-access-key-id",
        APP_SUPABASE_S3_SECRET_ACCESS_KEY: FAKE_SECRET,
      }),
    );

  test("FU10 attachmentDisposition: attachment, ASCII fallback and filename* (RFC 6266); no CR/LF/control characters, quotes only around the fallback", () => {
    assert.equal(
      attachmentDisposition(OWNER_NAME),
      `attachment; filename="${OWNER_NAME}"; filename*=UTF-8''Dokumen%20untuk%20testing%20upload%20file%20publikasi.pdf`,
    );
    const hostile = attachmentDisposition('Lap "akhir"\r\nSet-Cookie: a=1\\b 50% é\u0000\u007f.pdf');
    assert.equal(
      hostile,
      `attachment; filename="Lap _akhir_Set-Cookie: a=1_b 50_ _.pdf"; filename*=UTF-8''Lap%20%22akhir%22Set-Cookie%3A%20a%3D1%5Cb%2050%25%20%C3%A9.pdf`,
    );
    for (const value of [hostile, attachmentDisposition("\u0085x\u2028.pdf"), attachmentDisposition("a\tb\u001b.pdf")]) {
      assert.equal(/[\u0000-\u001f\u007f-\u009f]/.test(value), false, `control character in ${JSON.stringify(value)}`);
      assert.equal(value.split('"').length - 1, 2, "two quotes: the fallback's");
      assert.match(value, /^attachment; filename="[\u0020-\u007e]*"; filename\*=UTF-8''[A-Za-z0-9!#$&+\-.^_`|~%]+$/);
    }
    assert.equal(attachmentDisposition("it's (v2)*.pdf"), `attachment; filename="it's (v2)*.pdf"; filename*=UTF-8''it%27s%20%28v2%29%2A.pdf`);
    assert.equal(attachmentDisposition("a\uD800.pdf"), `attachment; filename="a_.pdf"; filename*=UTF-8''a%EF%BF%BD.pdf`, "lone surrogate");
    assert.equal(attachmentDisposition("\r\n"), `attachment; filename="download.pdf"; filename*=UTF-8''download.pdf`, "nothing left");
  });

  test("FU11 signedFileUrl: GET of the bucket key the adapter stores, 60 s, response-content-disposition = attachment with the stored name; bad names refused", async () => {
    const s3 = fakeS3();
    const sign = async (file: { filename?: string | null; prefix?: string | null; _objectKey?: string | null }) =>
      new URL(await signedFileUrl({ id: 1, ...file }, s3));

    const url = await sign({ filename: OWNER_NAME, prefix: "", _objectKey: "21b8a1b2-c804-44ef-9b91-9948d1db38b8" });
    assert.equal(url.protocol, "https:");
    assert.equal(url.host, "abcref.storage.supabase.co");
    assert.equal(url.pathname, "/storage/v1/s3/publication-files/21b8a1b2-c804-44ef-9b91-9948d1db38b8/Dokumen%20untuk%20testing%20upload%20file%20publikasi.pdf");
    assert.equal(url.searchParams.get("X-Amz-Expires"), "60");
    assert.equal(url.searchParams.get("response-content-disposition"), attachmentDisposition(OWNER_NAME));
    assert.ok(url.searchParams.get("X-Amz-Signature"), "signed");
    assert.equal(url.href.includes(FAKE_SECRET), false, "no secret key in the URL");

    // Object keys as plugin-cloud-storage 3.93.0 reads them: <prefix>/<_objectKey>/<name>, cleaned.
    const keys: [string, { filename: string; prefix?: string | null; _objectKey?: string | null }, string][] = [
      ["server upload (no folder)", { filename: "fixture-test-downloads-a.pdf", prefix: null }, "/fixture-test-downloads-a.pdf"],
      ["prefix and object key", { filename: "a.pdf", prefix: "p", _objectKey: "k" }, "/p/k/a.pdf"],
      ["dot segments and slashes", { filename: "a.pdf", prefix: "/../p//q/", _objectKey: "./k" }, "/p/q/k/a.pdf"],
      ["path in the name", { filename: "x/../b\\a.pdf" }, "/a.pdf"],
      ["double-encoded prefix dropped", { filename: "a.pdf", prefix: "%252e%252e" }, "/a.pdf"],
    ];
    for (const [label, file, key] of keys) {
      const signed = await sign(file);
      assert.equal(signed.pathname, `/storage/v1/s3/publication-files${key}`, label);
      assert.equal(signed.searchParams.get("response-content-disposition"), attachmentDisposition(key.slice(key.lastIndexOf("/") + 1)), `${label}: disposition of the stored name`);
    }

    for (const filename of ["", null, undefined, "/", "dir/", ".."]) {
      await assert.rejects(async () => sign({ filename }), FileStorageError, `filename ${JSON.stringify(filename)}`);
    }
  });
});

describe("payload/collections/PublicationFiles.ts and Publications.files", () => {
  test("FU7 access, fields and upload config: staff write, anonymous Local read = ready + public (+ registered with accounts on), REST and GraphQL denied, PDF only, no versions", async () => {
    const admin = fakeReq({ user: fakeUser("admin", 1) });
    const editor = fakeReq({ user: fakeUser("editor", 2) });
    const anonymousLocal = fakeReq({ payloadAPI: "local" });
    const anonymousRest = fakeReq({ payloadAPI: "REST" });
    const anonymousGraphql = fakeReq({ payloadAPI: "GraphQL" });
    const other = fakeReq({ user: fakeUser("editor", 3, "members") });
    const read = PublicationFiles.access?.read as Access;
    assert.equal(await runAccess(read, admin), true);
    assert.equal(await runAccess(read, editor), true);
    for (const [on, levels] of [
      [false, ["public"]],
      [true, ["public", "registered"]],
    ] as const) {
      await withAccounts(on, async () => {
        const where = { and: [{ status: { equals: "ready" } }, { accessLevel: { in: levels } }] };
        assert.deepEqual(publicAccessLevels(), levels, `accounts ${on ? "on" : "off"}: levels`);
        assert.deepEqual(publicFileRead(), where, `accounts ${on ? "on" : "off"}: file filter`);
        assert.deepEqual(await runAccess(read, anonymousLocal), where, `accounts ${on ? "on" : "off"}: anonymous Local API`);
        assert.equal(await runAccess(read, anonymousRest), false, "anonymous REST");
        assert.equal(await runAccess(read, anonymousGraphql), false, "anonymous GraphQL");
        assert.equal(await runAccess(read, other), false);
        assert.deepEqual(
          publicPublicationRead(),
          { and: [{ _status: { equals: "published" } }, { accessLevel: { in: levels } }] },
          `accounts ${on ? "on" : "off"}: publication filter`,
        );
        const publications = Publications.access?.read as Access;
        assert.deepEqual(await runAccess(publications, anonymousLocal), publicPublicationRead(), "Publications: anonymous Local API");
        assert.equal(await runAccess(publications, anonymousRest), false, "Publications: anonymous REST");
        assert.equal(await runAccess(publications, anonymousGraphql), false, "Publications: anonymous GraphQL");
      });
    }
    // M4 PR-2 (DECISIONS §2.22 decision 6): Production follows the account env set like Preview.
    await withAccounts(true, async () => {
      process.env.VERCEL_ENV = "production";
      assert.deepEqual(publicAccessLevels(), ["public", "registered"], "VERCEL_ENV=production with accounts on: registered listed");
    });
    await withAccounts(false, async () => {
      process.env.VERCEL_ENV = "production";
      assert.deepEqual(publicAccessLevels(), ["public"], "VERCEL_ENV=production with accounts off: registered hidden");
    });
    for (const operation of ["create", "update", "delete"] as const) {
      const access = PublicationFiles.access?.[operation] as Access;
      assert.equal(await runAccess(access, admin), true, `${operation} admin`);
      assert.equal(await runAccess(access, editor), true, `${operation} editor`);
      assert.equal(await runAccess(access, anonymousLocal), false, `${operation} anonymous Local API`);
      assert.equal(await runAccess(access, anonymousRest), false, `${operation} anonymous REST`);
    }
    assert.equal(PublicationFiles.versions, undefined, "no versions: edits apply at once");
    const upload = PublicationFiles.upload as { mimeTypes?: string[] };
    assert.deepEqual(upload.mimeTypes, ["application/pdf"]);

    const accessLevel = fieldOf(PublicationFiles, "accessLevel");
    assert.equal(accessLevel.required, true);
    assert.equal("defaultValue" in accessLevel, false, "accessLevel has no default");
    assert.deepEqual((accessLevel.options as { value: string }[]).map((option) => option.value), LEVELS);
    const kind = fieldOf(PublicationFiles, "kind");
    assert.deepEqual(
      (kind.options as { value: string }[]).map((option) => option.value),
      ["preview", "full_document", "appendix", "dataset", "supplementary", "other"],
    );
    for (const name of ["label", "kind", "language"]) assert.equal(fieldOf(PublicationFiles, name).required, true, `${name} required`);
    const status = fieldOf(PublicationFiles, "status");
    const statusAccess = status.access as { create: FieldAccess; update: FieldAccess };
    assert.equal(statusAccess.create({ req: admin } as Parameters<FieldAccess>[0]), false, "status not writable on create");
    assert.equal(statusAccess.update({ req: admin } as Parameters<FieldAccess>[0]), false, "status not writable on update");
    assert.deepEqual(PublicationFiles.hooks?.beforeChange, [setFileStatus, refuseOversizedFile, refuseLiveFileReplacement]);
    assert.deepEqual(PublicationFiles.hooks?.beforeDelete, [refuseLiveFileDelete]);

    const files = fieldOf(Publications, "files");
    assert.equal(files.type, "upload");
    assert.equal(files.relationTo, "publication-files");
    assert.equal(files.hasMany, true);
    assert.equal((SHARED_FIELDS as readonly string[]).includes("files"), false, "files are not a DEC-004 shared field");
  });
});

describe("payload/hooks/publication-files.ts", () => {
  test("FU8 status ready on create, size limit, decision 8: replace or delete refused on a live publication", async () => {
    assert.deepEqual(await setFileStatus(beforeChangeArgs({ data: { label: "x", status: "failed" }, operation: "create" })), {
      label: "x",
      status: "ready",
    });
    assert.deepEqual(await setFileStatus(beforeChangeArgs({ data: { label: "y" }, operation: "update" })), { label: "y" });

    const withFile = (size: number) => {
      const req = fakeReq({ user: fakeUser("editor", 2) });
      attachFile(req, size);
      return req;
    };
    assert.deepEqual(
      await refuseOversizedFile(beforeChangeArgs({ data: { filesize: PUBLICATION_FILE_MAX_BYTES }, req: withFile(PUBLICATION_FILE_MAX_BYTES) })),
      { filesize: PUBLICATION_FILE_MAX_BYTES },
    );
    await assert.rejects(async () => refuseOversizedFile(beforeChangeArgs({ data: {}, req: withFile(PUBLICATION_FILE_MAX_BYTES + 1) })), APIError);
    await assert.rejects(
      async () => refuseOversizedFile(beforeChangeArgs({ data: { filesize: PUBLICATION_FILE_MAX_BYTES + 1 }, req: withFile(10) })),
      APIError,
    );
    const noFile = fakeReq({ user: fakeUser("editor", 2) });
    assert.deepEqual(await refuseOversizedFile(beforeChangeArgs({ data: { filesize: PUBLICATION_FILE_MAX_BYTES + 1 }, req: noFile })), {
      filesize: PUBLICATION_FILE_MAX_BYTES + 1,
    }, "metadata edit without a file: not checked");
    assert.equal(PUBLICATION_FILE_MAX_BYTES, 52_428_800);

    const original = { id: 5, filename: "a.pdf" };
    // Live publication lists the file: a new upload is refused.
    const live = countingReq(1);
    attachFile(live.req, 10);
    await assert.rejects(
      async () => refuseLiveFileReplacement(beforeChangeArgs({ data: { filename: "a.pdf" }, operation: "update", originalDoc: original, req: live.req })),
      (error: unknown) => error instanceof APIError && error.status === 400 && /tidak dapat diganti/.test(error.message),
    );
    assert.equal(live.calls.length, 1);
    assert.equal(live.calls[0]?.method, "count");
    assert.equal(live.calls[0]?.args.collection, "publications");
    assert.deepEqual(live.calls[0]?.args.where, { and: [{ files: { equals: 5 } }, { _status: { equals: "published" } }] });
    assert.equal(live.calls[0]?.args.overrideAccess, true);
    assert.equal(live.calls[0]?.args.req, live.req, "the save's transaction");
    // A new filename without a file counts as a replacement too.
    const renamed = countingReq(1);
    await assert.rejects(async () =>
      refuseLiveFileReplacement(beforeChangeArgs({ data: { filename: "b.pdf" }, operation: "update", originalDoc: original, req: renamed.req })),
    );
    // Not live: allowed.
    const draftOnly = countingReq(0);
    attachFile(draftOnly.req, 10);
    assert.deepEqual(
      await refuseLiveFileReplacement(beforeChangeArgs({ data: { filename: "a.pdf" }, operation: "update", originalDoc: original, req: draftOnly.req })),
      { filename: "a.pdf" },
    );
    // Metadata edit (no file, same filename) and create: no query.
    const metadata = countingReq(1);
    await refuseLiveFileReplacement(beforeChangeArgs({ data: { filename: "a.pdf", label: "Baru" }, operation: "update", originalDoc: original, req: metadata.req }));
    await refuseLiveFileReplacement(beforeChangeArgs({ data: { filename: "a.pdf" }, operation: "create", req: metadata.req }));
    assert.equal(metadata.calls.length, 0, "no query for a metadata edit or a create");

    const deleteLive = countingReq(1);
    await assert.rejects(
      async () => refuseLiveFileDelete(beforeDeleteArgs({ id: 5, req: deleteLive.req })),
      (error: unknown) => error instanceof APIError && error.status === 400 && /tidak dapat dihapus/.test(error.message),
    );
    const deleteFree = countingReq(0);
    await refuseLiveFileDelete(beforeDeleteArgs({ id: 5, req: deleteFree.req }));
    assert.deepEqual(deleteFree.calls[0]?.args.where, { and: [{ files: { equals: 5 } }, { _status: { equals: "published" } }] });
  });
});

describe("payload/hooks/one-publication-per-file.ts", () => {
  test("FU9 a file belongs to one publication: other records' main rows and latest versions, duplicates in the list", async () => {
    const free = countingReq(0, 0);
    const data = { files: [5, { id: 6 }] };
    assert.equal(await refuseFileOfAnotherPublication(beforeChangeArgs({ data, originalDoc: { id: 9 }, req: free.req })), data);
    assert.deepEqual(free.calls.map((call) => call.method), ["count", "countVersions"]);
    assert.deepEqual(free.calls[0]?.args.where, { and: [{ files: { in: ["5", "6"] } }, { id: { not_equals: 9 } }] });
    assert.deepEqual(free.calls[1]?.args.where, {
      and: [{ latest: { equals: true } }, { "version.files": { in: ["5", "6"] } }, { parent: { not_equals: 9 } }],
    });
    for (const call of free.calls) {
      assert.equal(call.args.overrideAccess, true);
      assert.equal(call.args.req, free.req);
    }

    const created = countingReq(0, 0);
    await refuseFileOfAnotherPublication(beforeChangeArgs({ data: { files: [5] }, req: created.req }));
    assert.deepEqual(created.calls[0]?.args.where, { and: [{ files: { in: ["5"] } }] }, "create: no self to exclude");

    const isFilesError = (error: unknown) => error instanceof ValidationError && JSON.stringify(error.data).includes('"path":"files"');
    await assert.rejects(async () => refuseFileOfAnotherPublication(beforeChangeArgs({ data: { files: [5] }, originalDoc: { id: 9 }, req: countingReq(1, 0).req })), isFilesError);
    await assert.rejects(async () => refuseFileOfAnotherPublication(beforeChangeArgs({ data: { files: [5] }, originalDoc: { id: 9 }, req: countingReq(0, 1).req })), isFilesError);
    const duplicate = countingReq(0, 0);
    await assert.rejects(async () => refuseFileOfAnotherPublication(beforeChangeArgs({ data: { files: [5, 5] }, originalDoc: { id: 9 }, req: duplicate.req })), isFilesError);
    assert.equal(duplicate.calls.length, 0);

    const none = countingReq(1, 1);
    for (const value of [{}, { files: [] }, { files: null }, { title: "x" }]) {
      await refuseFileOfAnotherPublication(beforeChangeArgs({ data: value, originalDoc: { id: 9 }, req: none.req }));
    }
    assert.equal(none.calls.length, 0, "no query without files in the save");
  });
});
