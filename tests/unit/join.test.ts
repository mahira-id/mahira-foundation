import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { APIError } from "payload";
import type { Access, CollectionBeforeChangeHook, Field, FieldAccess, PayloadRequest } from "payload";
import { APPLICATION_CV_MAX_BYTES, APPLICATION_STATUSES, CURRENT_STATUSES } from "../../lib/join/application-input";
import { PUBLIC_OPPORTUNITY_READ } from "../../payload/access/public-read";
import { ApplicationCvs, refuseOversizedCv } from "../../payload/collections/ApplicationCvs";
import { Applications } from "../../payload/collections/Applications";
import { Opportunities } from "../../payload/collections/Opportunities";
import { JoinSettings } from "../../payload/globals/JoinSettings";
import { setApplicationSystemFields } from "../../payload/hooks/applications";
import { denyPublicFallback } from "../../payload/hooks/deny-public-fallback";
import { PUBLICATION_FILE_MAX_BYTES, refuseFileOver, refuseOversizedFile, setFileStatus } from "../../payload/hooks/publication-files";
import { fakeReq, fakeUser } from "../helpers/fake-req";

/**
 * Join (M8-03, DECISIONS §2.27): config and access of the `opportunities`,
 * `application-cvs` and `applications` collections and the `join-settings`
 * global, the system fields of a new application and the CV size limit. No
 * database.
 */
const admin = () => fakeReq({ user: fakeUser("admin", 1) });
const editor = () => fakeReq({ user: fakeUser("editor", 2) });
const adminLocal = () => fakeReq({ user: fakeUser("admin", 1), payloadAPI: "local" });
const editorLocal = () => fakeReq({ user: fakeUser("editor", 2), payloadAPI: "local" });
const anonymousRest = () => fakeReq({ payloadAPI: "REST" });
const anonymousLocal = () => fakeReq({ payloadAPI: "local" });
const anonymousGraphQL = () => fakeReq({ payloadAPI: "GraphQL" });

async function run(access: unknown, req: PayloadRequest): Promise<unknown> {
  assert.equal(typeof access, "function", "access function must be defined");
  return (access as Access)({ req } as Parameters<Access>[0]);
}

function runField(access: FieldAccess | undefined, req: PayloadRequest): unknown {
  assert.equal(typeof access, "function", "field access function must be defined");
  return (access as FieldAccess)({ req } as Parameters<FieldAccess>[0]);
}

type NamedField = Field & { name: string; access?: { create?: FieldAccess; update?: FieldAccess } };
function field(fields: Field[], name: string): NamedField {
  const found = fields.find((f) => "name" in f && f.name === name);
  assert.ok(found, `field ${name} must exist`);
  return found as NamedField;
}

type Args = Record<string, unknown>;
const beforeChangeArgs = (args: Args) => args as unknown as Parameters<CollectionBeforeChangeHook>[0];
function withFile(size: number): PayloadRequest {
  const req = fakeReq({ payloadAPI: "local" });
  (req as unknown as { file: { size: number } }).file = { size };
  return req;
}

describe("payload/collections/Applications.ts and ApplicationCvs.ts access", () => {
  for (const collection of [Applications, ApplicationCvs]) {
    test(`JAU1 ${collection.slug} read/update/delete: Admin only; Editor, anonymous Local API, REST and GraphQL denied`, async () => {
      for (const operation of ["read", "update", "delete"] as const) {
        const access = collection.access?.[operation];
        assert.equal(await run(access, admin()), true, `${operation} admin`);
        assert.equal(await run(access, adminLocal()), true, `${operation} admin Local API`);
        for (const [name, req] of [
          ["editor", editor()],
          ["editor Local API", editorLocal()],
          ["anonymous Local API", anonymousLocal()],
          ["anonymous REST", anonymousRest()],
          ["anonymous GraphQL", anonymousGraphQL()],
          ["unknown role", fakeReq({ user: fakeUser("superuser", 3), payloadAPI: "local" })],
        ] as const) {
          assert.equal(await run(access, req), false, `${operation} ${name}`);
        }
      }
      assert.equal(collection.versions, undefined, "no versions");
    });

    test(`JAU2 ${collection.slug} create: anonymous Local API only; anonymous REST, GraphQL, Editor and Admin denied`, async () => {
      const create = collection.access?.create;
      assert.equal(await run(create, anonymousLocal()), true, "anonymous Local API (form endpoint)");
      for (const [name, req] of [
        ["anonymous REST", anonymousRest()],
        ["anonymous GraphQL", anonymousGraphQL()],
        ["editor", editor()],
        ["editor Local API", editorLocal()],
        ["admin", admin()],
        ["admin Local API", adminLocal()],
      ] as const) {
        assert.equal(await run(create, req), false, `create ${name}`);
      }
    });

    test(`JAU1 ${collection.slug} admin.hidden: hidden for Editor and anonymous, shown for Admin`, () => {
      const hidden = collection.admin?.hidden;
      assert.equal(typeof hidden, "function");
      const isHidden = (user: unknown) => (hidden as (args: { user: unknown }) => boolean)({ user });
      assert.equal(isHidden(fakeUser("admin", 1)), false);
      assert.equal(isHidden(fakeUser("editor", 2)), true);
      assert.equal(isHidden(null), true);
    });
  }
});

describe("payload/globals/JoinSettings.ts", () => {
  test("JAU3 join-settings: update Admin only; read staff and anonymous Local API, never anonymous REST/GraphQL; closed by default", async () => {
    const update = JoinSettings.access?.update;
    assert.equal(await run(update, admin()), true, "update admin");
    for (const req of [editor(), anonymousLocal(), anonymousRest()]) assert.equal(await run(update, req), false, "update: Admin only");
    const read = JoinSettings.access?.read;
    for (const req of [admin(), editor(), anonymousLocal()]) assert.equal(await run(read, req), true, "read");
    for (const req of [anonymousRest(), anonymousGraphQL()]) assert.equal(await run(read, req), false, "read denied");
    const open = field(JoinSettings.fields, "applicationsOpen") as NamedField & { type: string; defaultValue?: unknown };
    assert.equal(open.type, "checkbox");
    assert.equal(open.defaultValue, false, "the form is closed until an Admin opens it");
    assert.equal(JoinSettings.versions, undefined, "no drafts: the switch applies at once");
  });
});

describe("applications system fields", () => {
  test("JAU4 status: create never writable, update Admin only; values baru, ditinjau, diterima, ditolak; default baru", () => {
    const status = field(Applications.fields, "status") as NamedField & { options: { value: string }[]; defaultValue?: unknown };
    for (const req of [admin(), editor(), anonymousLocal(), anonymousRest()]) {
      assert.equal(runField(status.access?.create, req), false, "status create: never");
    }
    assert.equal(runField(status.access?.update, admin()), true, "status update: admin");
    for (const req of [editor(), anonymousLocal(), anonymousRest()]) {
      assert.equal(runField(status.access?.update, req), false, "status update: Admin only");
    }
    assert.deepEqual(status.options.map((o) => o.value), ["baru", "ditinjau", "diterima", "ditolak"]);
    assert.deepEqual(APPLICATION_STATUSES.map((s) => s.value), ["baru", "ditinjau", "diterima", "ditolak"]);
    assert.equal(status.defaultValue, "baru");

    const consentAt = field(Applications.fields, "consentAt");
    for (const req of [admin(), anonymousLocal()]) {
      assert.equal(runField(consentAt.access?.create, req), false, "consentAt create: never");
      assert.equal(runField(consentAt.access?.update, req), false, "consentAt update: never");
    }
  });

  test("JAU4 create sets status baru and consentAt now, whatever the client sent; update keeps stored values", async () => {
    assert.deepEqual(Applications.hooks?.beforeChange, [setApplicationSystemFields]);
    const before = Date.now();
    const created = (await setApplicationSystemFields(
      beforeChangeArgs({ data: { fullName: "x", status: "diterima", consentAt: "2000-01-01T00:00:00.000Z" }, operation: "create" }),
    )) as Record<string, unknown>;
    assert.equal(created.status, "baru");
    assert.equal(created.fullName, "x");
    const consent = Date.parse(String(created.consentAt));
    assert.ok(consent >= before && consent <= Date.now(), "consentAt is the server time");
    assert.deepEqual(await setApplicationSystemFields(beforeChangeArgs({ data: { status: "ditinjau" }, operation: "update" })), { status: "ditinjau" });
  });

  test("approved form fields only: required set, optional set, currentStatus values, nothing never-collected", () => {
    const names = Applications.fields.map((f) => ("name" in f ? f.name : ""));
    const required = Applications.fields.filter((f) => "required" in f && f.required).map((f) => ("name" in f ? f.name : ""));
    assert.deepEqual(required.sort(), [
      "availabilityDuration",
      "availableFrom",
      "city",
      "consentAt",
      "currentStatus",
      "cv",
      "email",
      "fieldOfStudy",
      "fullName",
      "institution",
      "motivation",
      "opportunity",
      "phone",
      "status",
      "submittedLocale",
    ]);
    for (const optional of ["portfolioUrl", "experience", "referralSource"]) {
      assert.ok(names.includes(optional), optional);
      assert.ok(!required.includes(optional), `${optional} optional`);
    }
    assert.equal(names.length, 18);
    for (const pattern of [/nik|ktp/i, /birth|lahir/i, /photo|foto/i, /religion|agama/i, /marital|nikah/i, /address|alamat/i]) {
      assert.ok(!names.some((name) => pattern.test(name)), `never collected: ${pattern}`);
    }
    const currentStatus = field(Applications.fields, "currentStatus") as NamedField & { options: { value: string }[] };
    assert.deepEqual(currentStatus.options.map((o) => o.value), ["student", "fresh_graduate", "professional", "other"]);
    assert.deepEqual(CURRENT_STATUSES.map((s) => s.value), ["student", "fresh_graduate", "professional", "other"]);
    assert.equal((field(Applications.fields, "cv") as NamedField & { relationTo: string }).relationTo, "application-cvs");
    assert.equal((field(Applications.fields, "opportunity") as NamedField & { relationTo: string }).relationTo, "opportunities");
  });
});

describe("application-cvs upload", () => {
  test("JAU5 refuseFileOver: CV limit 2 MB (2 MB + 1 byte refused); publication limit unchanged", async () => {
    assert.equal(APPLICATION_CV_MAX_BYTES, 2_097_152);
    assert.deepEqual(ApplicationCvs.hooks?.beforeChange, [setFileStatus, refuseOversizedCv]);
    assert.deepEqual(ApplicationCvs.upload, { mimeTypes: ["application/pdf"] });
    assert.deepEqual(await refuseOversizedCv(beforeChangeArgs({ data: {}, req: withFile(APPLICATION_CV_MAX_BYTES) })), {});
    await assert.rejects(async () => refuseOversizedCv(beforeChangeArgs({ data: {}, req: withFile(APPLICATION_CV_MAX_BYTES + 1) })), (error: unknown) => {
      assert.ok(error instanceof APIError);
      assert.match(error.message, /2 MB/);
      return true;
    });
    await assert.rejects(
      async () => refuseOversizedCv(beforeChangeArgs({ data: { filesize: APPLICATION_CV_MAX_BYTES + 1 }, req: withFile(10) })),
      APIError,
      "declared size counts",
    );
    const custom = refuseFileOver(1_048_576);
    await assert.rejects(async () => custom(beforeChangeArgs({ data: {}, req: withFile(1_048_577) })), /1 MB/);
    assert.deepEqual(await refuseOversizedFile(beforeChangeArgs({ data: {}, req: withFile(APPLICATION_CV_MAX_BYTES + 1) })), {}, "50 MB limit unchanged");
    await assert.rejects(async () => refuseOversizedFile(beforeChangeArgs({ data: {}, req: withFile(PUBLICATION_FILE_MAX_BYTES + 1) })), /50 MB/);
  });
});

describe("payload/collections/Opportunities.ts", () => {
  test("access as Events: staff read all; anonymous Local API = published only; REST/GraphQL denied; edit staff; delete Admin only", async () => {
    const read = Opportunities.access?.read;
    assert.equal(await run(read, admin()), true);
    assert.equal(await run(read, editor()), true);
    assert.deepEqual(await run(read, anonymousLocal()), PUBLIC_OPPORTUNITY_READ);
    assert.deepEqual(PUBLIC_OPPORTUNITY_READ, { _status: { equals: "published" } });
    assert.equal(await run(read, anonymousRest()), false);
    assert.equal(await run(read, anonymousGraphQL()), false);
    for (const operation of ["create", "update", "readVersions"] as const) {
      const access = Opportunities.access?.[operation];
      assert.equal(await run(access, admin()), true, `${operation} admin`);
      assert.equal(await run(access, editor()), true, `${operation} editor (DEC-016)`);
      for (const req of [anonymousLocal(), anonymousRest()]) assert.equal(await run(access, req), false, `${operation} denied`);
    }
    assert.equal(await run(Opportunities.access?.delete, admin()), true);
    for (const req of [editor(), anonymousLocal(), anonymousRest()]) assert.equal(await run(Opportunities.access?.delete, req), false);
    assert.deepEqual(Opportunities.hooks?.beforeOperation, [denyPublicFallback]);
  });

  test("fields: localized title, slug, summary, sections, location; shared sortOrder and enReady; drafts", () => {
    for (const name of ["title", "slug", "summary", "sections", "location"]) {
      assert.equal((field(Opportunities.fields, name) as NamedField & { localized?: boolean }).localized, true, `${name} localized`);
    }
    for (const name of ["sortOrder", "enReady"]) {
      assert.notEqual((field(Opportunities.fields, name) as NamedField & { localized?: boolean }).localized, true, `${name} shared`);
    }
    const max = (name: string) => (field(Opportunities.fields, name) as NamedField & { maxLength?: number }).maxLength;
    assert.equal(max("title"), 200);
    assert.equal(max("summary"), 300);
    assert.equal(max("location"), 120);
    assert.deepEqual(Opportunities.versions, { drafts: true, maxPerDoc: 25 });
  });
});
