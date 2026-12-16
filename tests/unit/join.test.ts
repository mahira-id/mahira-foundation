import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { APIError } from "payload";
import type { Access, CollectionBeforeChangeHook, Field, FieldAccess, Payload, PayloadRequest } from "payload";
import { ApplicationSaveError, submitApplication, type ApplicationWritePort } from "../../lib/cms/join-applications";
import {
  findApplicationsOpen,
  findPublicOpportunities,
  findPublicOpportunity,
  findPublicOpportunityById,
  OPPORTUNITY_DETAIL_SELECT,
  OPPORTUNITY_SELECT,
} from "../../lib/cms/join-query";
import {
  APPLICATION_CV_MAX_BYTES,
  APPLICATION_LIMITS,
  APPLICATION_STATUSES,
  checkCv,
  CURRENT_STATUSES,
  CV_NAME_MAX_LENGTH,
  cvObjectName,
  FIELD_KEYS,
  HONEYPOT_FIELD,
  isAvailableFrom,
  isHoneypotFilled,
  MAX_BODY_BYTES,
  MAX_READ_BYTES,
  parseApplication,
  readFormLocale,
  readInvalidFields,
  readOpportunityId,
  type ApplicationValue,
  type FieldKey,
} from "../../lib/join/application-input";
import {
  applyPath,
  applyStatusHref,
  isOpportunityVisible,
  joinPath,
  opportunityCards,
  readApplyStatus,
  sortOpportunities,
  toOpportunityPage,
  type OpportunityDoc,
} from "../../lib/join/opportunity-view";
import { fixturePdf } from "../helpers/pdf";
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

// ------------------------------------------------------------------ form input (c-secure, plan C5)
/** 2027-03-10 05:00 UTC: "today" is 2027-03-10, "yesterday" 2027-03-09. */
const NOW = Date.UTC(2027, 2, 10, 5, 0, 0);
const CONTEXT = { opportunity: 7, locale: "id" as const, now: NOW };
const REQUIRED_KEYS = [
  "fullName",
  "email",
  "phone",
  "city",
  "currentStatus",
  "institution",
  "fieldOfStudy",
  "motivation",
  "availableFrom",
  "availabilityDuration",
  "consent",
] as const;

function validFields(): Record<string, string> {
  return {
    fullName: "Budi Santoso",
    email: "budi@example.invalid",
    phone: "+62 812-3456-7890",
    city: "Jakarta",
    currentStatus: "student",
    institution: "Universitas Contoh",
    fieldOfStudy: "Ekonomi pembangunan",
    motivation: "Saya ingin belajar riset kebijakan.",
    availableFrom: "2027-04-01",
    availabilityDuration: "3 bulan",
    consent: "on",
  };
}

function form(fields: Record<string, string | Blob>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
}

function failedFields(fields: Record<string, string | Blob>): FieldKey[] {
  const result = parseApplication(form(fields), CONTEXT);
  return result.ok ? [] : result.fields;
}

function parsedValue(fields: Record<string, string | Blob>): ApplicationValue {
  const result = parseApplication(form(fields), CONTEXT);
  assert.equal(result.ok, true, `expected a valid form, failed: ${result.ok ? "" : result.fields.join(",")}`);
  return (result as { ok: true; value: ApplicationValue }).value;
}

describe("lib/join/application-input.ts parseApplication", () => {
  test("JNU1 a complete form is accepted: NFKC + trim, CRLF as LF, empty optional fields null, unknown fields (status, consentAt) ignored", () => {
    const value = parsedValue({
      ...validFields(),
      fullName: "  \uff22udi\u00a0Santoso ",
      motivation: "Baris satu\r\nBaris dua\r\n",
      portfolioUrl: "",
      experience: "  ",
      status: "diterima",
      consentAt: "2000-01-01T00:00:00.000Z",
      submittedLocale: "en",
    });
    assert.deepEqual(value, {
      opportunity: 7,
      submittedLocale: "id",
      fullName: "Budi Santoso",
      email: "budi@example.invalid",
      phone: "+62 812-3456-7890",
      city: "Jakarta",
      currentStatus: "student",
      institution: "Universitas Contoh",
      fieldOfStudy: "Ekonomi pembangunan",
      motivation: "Baris satu\nBaris dua",
      availableFrom: "2027-04-01",
      availabilityDuration: "3 bulan",
      portfolioUrl: null,
      experience: null,
      referralSource: null,
    });
    const optional = parsedValue({
      ...validFields(),
      portfolioUrl: "https://www.linkedin.com/in/budi",
      experience: "Asisten riset",
      referralSource: "Instagram",
    });
    assert.equal(optional.portfolioUrl, "https://www.linkedin.com/in/budi");
    assert.equal(optional.experience, "Asisten riset");
    assert.equal(optional.referralSource, "Instagram");
  });

  test("JNU2 each required field missing, blank or a file instead of text is named, alone, in fields", () => {
    for (const key of REQUIRED_KEYS) {
      const fields = validFields();
      delete fields[key];
      assert.deepEqual(failedFields(fields), [key], `${key} missing`);
      assert.deepEqual(failedFields({ ...validFields(), [key]: "   " }), [key], `${key} blank`);
      assert.deepEqual(failedFields({ ...validFields(), [key]: new Blob(["x"]) }), [key], `${key} as a file`);
    }
    const all = parseApplication(form({}), CONTEXT);
    assert.equal(all.ok, false);
    assert.deepEqual((all as { fields: FieldKey[] }).fields, [...REQUIRED_KEYS].sort((a, b) => FIELD_KEYS.indexOf(a) - FIELD_KEYS.indexOf(b)), "empty form: every required key, in form order");
  });

  test("JNU3 every length limit: at the limit accepted, one character more refused (a CRLF counts as one)", () => {
    const limits: Array<[FieldKey, number]> = [
      ["fullName", APPLICATION_LIMITS.fullName],
      ["city", APPLICATION_LIMITS.city],
      ["institution", APPLICATION_LIMITS.institution],
      ["fieldOfStudy", APPLICATION_LIMITS.fieldOfStudy],
      ["motivation", APPLICATION_LIMITS.motivation],
      ["availabilityDuration", APPLICATION_LIMITS.availabilityDuration],
      ["experience", APPLICATION_LIMITS.experience],
      ["referralSource", APPLICATION_LIMITS.referralSource],
    ];
    for (const [key, limit] of limits) {
      assert.deepEqual(failedFields({ ...validFields(), [key]: "a".repeat(limit) }), [], `${key} at ${limit}`);
      assert.deepEqual(failedFields({ ...validFields(), [key]: "a".repeat(limit + 1) }), [key], `${key} at ${limit + 1}`);
    }
    assert.equal(APPLICATION_LIMITS.motivation, 1500);
    const crlf = `${"a".repeat(749)}\r\n${"a".repeat(750)}`;
    assert.equal(crlf.length, 1501);
    assert.deepEqual(failedFields({ ...validFields(), motivation: crlf }), [], "1500 characters once CRLF is LF");
    const email254 = `${"a".repeat(242)}@example.com`;
    assert.equal(email254.length, 254);
    assert.deepEqual(failedFields({ ...validFields(), email: email254 }), []);
    assert.deepEqual(failedFields({ ...validFields(), email: `a${email254}` }), ["email"]);
    const url300 = `https://example.com/${"a".repeat(280)}`;
    assert.equal(url300.length, 300);
    assert.deepEqual(failedFields({ ...validFields(), portfolioUrl: url300 }), []);
    assert.deepEqual(failedFields({ ...validFields(), portfolioUrl: `${url300}a` }), ["portfolioUrl"]);
  });

  test("JNU4 email: the save boundary's pattern (Payload validations.email) and at most 254 characters", () => {
    for (const email of ["budi.santoso+join@example.co.id", "b_s@sub.example.org", "BUDI@EXAMPLE.COM"]) {
      assert.deepEqual(failedFields({ ...validFields(), email }), [], email);
    }
    for (const email of ["budi", "budi@", "@example.com", "budi @example.com", "budi@example", "budi..s@example.com", "budi@-example.com", '"budi"@example.com', "budi@exa_mple.com"]) {
      assert.deepEqual(failedFields({ ...validFields(), email }), ["email"], email);
    }
  });

  test("JNU5 phone: digits, spaces, brackets, hyphens and a leading +, 8–20 characters after the +, at least 8 digits", () => {
    for (const phone of ["+62 812-3456-7890", "(021) 555-1234", "08123456789", "+6281234567890123456"]) {
      assert.deepEqual(failedFields({ ...validFields(), phone }), [], phone);
    }
    for (const phone of ["0812 abc 789", "+62-12-34", "(((((((((", "1234567", "+".concat("1".repeat(21)), "62+81234567", "0812345678\u0661"]) {
      assert.deepEqual(failedFields({ ...validFields(), phone }), ["phone"], phone);
    }
  });

  test("JNU6 LinkedIn/portfolio URL: optional; only an https URL with a host and without credentials", () => {
    assert.deepEqual(failedFields({ ...validFields(), portfolioUrl: "https://www.linkedin.com/in/budi" }), []);
    assert.deepEqual(failedFields({ ...validFields(), portfolioUrl: "  " }), [], "blank: left out");
    for (const portfolioUrl of ["http://example.com", "javascript:alert(1)", "https://user:pass@example.com", "example.com", "https://", "data:text/html,x"]) {
      assert.deepEqual(failedFields({ ...validFields(), portfolioUrl }), ["portfolioUrl"], portfolioUrl);
    }
  });

  test("JNU7 availableFrom: a real YYYY-MM-DD date, not before yesterday (UTC)", () => {
    assert.equal(isAvailableFrom("2027-03-10", NOW), true, "today");
    assert.equal(isAvailableFrom("2027-03-09", NOW), true, "yesterday");
    assert.equal(isAvailableFrom("2030-01-31", NOW), true, "later");
    for (const value of ["2027-03-08", "2027-02-30", "2027-13-01", "2027-3-10", "10-03-2027", "2027-03-10T00:00", "20270310", ""]) {
      assert.equal(isAvailableFrom(value, NOW), false, value);
    }
    assert.deepEqual(failedFields({ ...validFields(), availableFrom: "2027-03-08" }), ["availableFrom"]);
    assert.deepEqual(failedFields({ ...validFields(), availableFrom: "2027-02-29" }), ["availableFrom"], "no 29 February in 2027");
  });

  test("JNU8 currentStatus only from the list, consent only `on`, no control characters (line breaks and tabs only in long texts)", () => {
    for (const { value } of CURRENT_STATUSES) assert.deepEqual(failedFields({ ...validFields(), currentStatus: value }), [], value);
    for (const currentStatus of ["intern", "Student", "STUDENT", "baru"]) {
      assert.deepEqual(failedFields({ ...validFields(), currentStatus }), ["currentStatus"], currentStatus);
    }
    for (const consent of ["true", "yes", "ON", "1", ""]) assert.deepEqual(failedFields({ ...validFields(), consent }), ["consent"], `consent ${consent}`);
    assert.deepEqual(failedFields({ ...validFields(), fullName: "Budi\u0000Santoso" }), ["fullName"]);
    assert.deepEqual(failedFields({ ...validFields(), city: "Jakarta\nBarat" }), ["city"], "single-line field with a line break");
    assert.deepEqual(failedFields({ ...validFields(), motivation: "Satu\n\tdua" }), [], "line break and tab in a long text");
    assert.deepEqual(failedFields({ ...validFields(), experience: "Satu\u0007dua" }), ["experience"]);
  });

  test("JNU9 honeypot, locale and position readers", () => {
    assert.equal(HONEYPOT_FIELD, "website");
    assert.equal(isHoneypotFilled(form({})), false, "absent");
    assert.equal(isHoneypotFilled(form({ website: "" })), false, "empty");
    assert.equal(isHoneypotFilled(form({ website: "   " })), false, "blank");
    assert.equal(isHoneypotFilled(form({ website: "https://spam.example" })), true, "text");
    assert.equal(isHoneypotFilled(form({ website: new Blob(["x"]) })), true, "a file");
    assert.equal(readFormLocale(form({ locale: "id" })), "id");
    assert.equal(readFormLocale(form({ locale: "en" })), "en");
    for (const locale of ["ID", "fr", "", "id "]) assert.equal(readFormLocale(form({ locale })), null, locale);
    assert.equal(readFormLocale(form({})), null);
    assert.equal(readOpportunityId(form({ opportunity: "7" })), 7);
    assert.equal(readOpportunityId(form({ opportunity: "2147483647" })), 2_147_483_647);
    for (const opportunity of ["0", "-1", "07", "1.5", "abc", "", "2147483648", "1e3", " 7"]) {
      assert.equal(readOpportunityId(form({ opportunity })), null, opportunity);
    }
    assert.equal(readOpportunityId(form({})), null);
  });
});

describe("lib/join/application-input.ts CV and object name", () => {
  const pdf = fixturePdf("join cv");
  const withPdfHeader = (size: number) => {
    const bytes = Buffer.alloc(size, 0x20);
    bytes.write("%PDF-1.4\n", 0, "latin1");
    return bytes;
  };

  test("JNU10 checkCv: a PDF file of 1 byte to 2 MB with the %PDF- header; text, other types, empty, too large and renamed non-PDFs are refused", async () => {
    assert.equal(MAX_BODY_BYTES, APPLICATION_CV_MAX_BYTES + 65_536);
    assert.equal(MAX_READ_BYTES, 4_718_592);
    const fileOf = (data: Buffer, name: string, type?: string) => new File([new Uint8Array(data)], name, type === undefined ? {} : { type });
    const ok = await checkCv(fileOf(pdf, "CV Budi.pdf", "application/pdf"));
    assert.equal(ok.ok, true);
    assert.deepEqual(Buffer.from((ok as { data: Uint8Array }).data), pdf);
    assert.equal((ok as { name: string }).name, "CV Budi.pdf");
    assert.equal((await checkCv(fileOf(withPdfHeader(APPLICATION_CV_MAX_BYTES), "max.pdf", "application/pdf"))).ok, true, "exactly 2 MB");
    const refused: Array<[string, FormDataEntryValue | null]> = [
      ["no file", null],
      ["text", "%PDF-1.4"],
      ["octet-stream", fileOf(pdf, "cv.pdf", "application/octet-stream")],
      ["no type", fileOf(pdf, "cv.pdf")],
      ["empty", new File([], "cv.pdf", { type: "application/pdf" })],
      ["2 MB + 1 byte", fileOf(withPdfHeader(APPLICATION_CV_MAX_BYTES + 1), "big.pdf", "application/pdf")],
      ["renamed zip", fileOf(Buffer.from("PK\u0003\u0004 not a pdf", "latin1"), "cv.pdf", "application/pdf")],
      ["renamed text", new File(["Curriculum vitae"], "cv.pdf", { type: "application/pdf" })],
      ["header too late", fileOf(Buffer.concat([Buffer.from(" "), pdf]), "cv.pdf", "application/pdf")],
    ];
    for (const [label, entry] of refused) assert.equal((await checkCv(entry)).ok, false, label);
  });

  test("JNU10 cvObjectName: slug of the base name (at most 60 characters, else cv) + random hex + .pdf", () => {
    const hex = "0123456789abcdef01234567";
    assert.equal(cvObjectName("Budi Santoso CV (final).PDF", hex), `budi-santoso-cv-final-${hex}.pdf`);
    assert.equal(cvObjectName("", hex), `cv-${hex}.pdf`);
    assert.equal(cvObjectName(".pdf", hex), `cv-${hex}.pdf`);
    assert.equal(cvObjectName("((()))", hex), `cv-${hex}.pdf`);
    assert.equal(cvObjectName("Résumé Ñandú.pdf", hex), `resume-nandu-${hex}.pdf`);
    assert.equal(cvObjectName("C:\\fakepath\\..\\..\\evil.pdf", hex), `evil-${hex}.pdf`);
    assert.equal(cvObjectName("../../etc/passwd", hex), `passwd-${hex}.pdf`);
    assert.equal(cvObjectName("fixture-test-applications-cv.pdf", hex), `fixture-test-applications-cv-${hex}.pdf`, "test uploads keep their prefix");
    const long = cvObjectName(`${"a".repeat(59)} ${"b".repeat(30)}.pdf`, hex);
    const base = long.slice(0, -(hex.length + 5));
    assert.ok(base.length <= CV_NAME_MAX_LENGTH, `base ${base.length} characters`);
    assert.equal(base.endsWith("-"), false, "no trailing hyphen");
    assert.match(long, /^[a-z0-9-]+\.pdf$/);
  });

  test("JNU10 readInvalidFields: known keys only, once each, in form order; applyStatusHref and readApplyStatus", () => {
    assert.deepEqual(readInvalidFields("cv,email,unknown,email,<script>"), ["email", "cv"]);
    assert.deepEqual(readInvalidFields(["phone,consent", "email"]), ["phone", "consent"]);
    assert.deepEqual(readInvalidFields(undefined), []);
    assert.deepEqual(readInvalidFields("x".repeat(401)), []);
    assert.equal(applyStatusHref("id", "magang-riset", "invalid", ["email", "cv"]), "/id/join/magang-riset/apply?status=invalid&fields=email,cv");
    assert.equal(applyStatusHref("en", "research-intern", "sent"), "/en/join/research-intern/apply?status=sent");
    assert.equal(applyStatusHref("id", "magang-riset", "closed", ["email"]), "/id/join/magang-riset/apply?status=closed", "fields only with invalid");
    for (const status of ["sent", "closed", "invalid", "error"] as const) assert.equal(readApplyStatus(status), status);
    for (const value of ["SENT", "ok", "", undefined, null]) assert.equal(readApplyStatus(value), null, String(value));
    assert.equal(readApplyStatus(["closed", "sent"]), "closed");
  });
});

// ------------------------------------------------------------------ view model and reads (plan C7)
describe("lib/join/opportunity-view.ts", () => {
  const doc = (id: number, extra: Partial<OpportunityDoc> = {}): OpportunityDoc => ({
    id,
    title: `Posisi ${id}`,
    slug: `posisi-${id}`,
    summary: `Ringkasan ${id}`,
    _status: "published",
    enReady: true,
    createdAt: `2027-01-${String(10 + id).padStart(2, "0")}T00:00:00.000Z`,
    ...extra,
  });

  test("JNU11 visibility (published, texts, valid slug; EN also enReady), order (sortOrder, then newest), cards and pages, paths", () => {
    assert.equal(isOpportunityVisible(doc(1), "id"), true);
    assert.equal(isOpportunityVisible(doc(1), "en"), true);
    assert.equal(isOpportunityVisible(doc(1, { enReady: false }), "en"), false, "EN box unchecked");
    assert.equal(isOpportunityVisible(doc(1, { enReady: false }), "id"), true);
    assert.equal(isOpportunityVisible(doc(1, { _status: "draft" }), "id"), false);
    assert.equal(isOpportunityVisible(doc(1, { title: " " }), "id"), false);
    assert.equal(isOpportunityVisible(doc(1, { summary: null }), "id"), false);
    assert.equal(isOpportunityVisible(doc(1, { slug: "Bad Slug" }), "id"), false);
    assert.equal(isOpportunityVisible(null, "id"), false);
    const sorted = sortOpportunities([doc(1), doc(2, { sortOrder: 5 }), doc(3), doc(4, { sortOrder: 1 }), doc(5, { sortOrder: 5 })]).map((d) => d.id);
    assert.deepEqual(sorted, [4, 5, 2, 3, 1], "sortOrder ascending (ties newest first), then the ones without, newest first");
    const cards = opportunityCards([doc(1), doc(2, { _status: "draft" }), doc(3, { enReady: false, location: "Jakarta" })], "id");
    assert.deepEqual(cards.map((card) => card.id), [3, 1]);
    assert.deepEqual(cards[0], { id: 3, slug: "posisi-3", title: "Posisi 3", summary: "Ringkasan 3", location: "Jakarta", applyHref: "/id/join/posisi-3/apply" });
    assert.deepEqual(opportunityCards([doc(1), doc(3, { enReady: false })], "en").map((card) => card.id), [1]);
    const page = toOpportunityPage(doc(1, { summary: "Satu\n\nDua" }), "en");
    assert.deepEqual(page.intro, ["Satu", "Dua"]);
    assert.equal(page.summary, "Satu Dua");
    assert.equal(page.locale, "en");
    assert.deepEqual(page.sections, []);
    assert.equal(joinPath("id"), "/id/join");
    assert.equal(applyPath("en", "x"), "/en/join/x/apply");
  });
});

type FindArgs = Record<string, unknown>;
function recordingPort(docs: unknown[], settings: Record<string, unknown> = {}) {
  const calls: FindArgs[] = [];
  const find = async (args: FindArgs) => {
    calls.push(args);
    return { docs };
  };
  const findGlobal = async (args: FindArgs) => {
    calls.push(args);
    return settings;
  };
  return { payload: { find, findGlobal } as unknown as Pick<Payload, "find" | "findGlobal">, calls };
}

describe("lib/cms/join-query.ts", () => {
  test("JNU12 reads are anonymous: overrideAccess false, draft false, fallbackLocale false, no user, this locale; the switch is true only when checked", async () => {
    const anonymous = { fallbackLocale: false, draft: false, overrideAccess: false };
    assert.equal("sections" in OPPORTUNITY_SELECT, false, "the index does not read sections");
    assert.equal(OPPORTUNITY_DETAIL_SELECT.sections, true);
    const list = recordingPort([{ id: 1 }]);
    assert.deepEqual(await findPublicOpportunities(list.payload, "en"), [{ id: 1 }]);
    assert.deepEqual(list.calls, [{ collection: "opportunities", select: OPPORTUNITY_SELECT, sort: "id", depth: 0, pagination: false, locale: "en", ...anonymous }]);
    const one = recordingPort([]);
    assert.equal(await findPublicOpportunity(one.payload, "id", "magang"), null);
    assert.deepEqual(one.calls, [
      { collection: "opportunities", where: { slug: { equals: "magang" } }, select: OPPORTUNITY_DETAIL_SELECT, limit: 1, depth: 0, locale: "id", ...anonymous },
    ]);
    const byId = recordingPort([{ id: 5 }]);
    assert.deepEqual(await findPublicOpportunityById(byId.payload, 5, "en"), { id: 5 });
    assert.deepEqual(byId.calls, [
      { collection: "opportunities", where: { id: { equals: 5 } }, select: OPPORTUNITY_SELECT, limit: 1, depth: 0, locale: "en", ...anonymous },
    ]);
    for (const [settings, expected] of [
      [{ applicationsOpen: true }, true],
      [{ applicationsOpen: false }, false],
      [{ applicationsOpen: null }, false],
      [{}, false],
      [{ applicationsOpen: "true" }, false],
    ] as const) {
      const port = recordingPort([], settings);
      assert.equal(await findApplicationsOpen(port.payload), expected, JSON.stringify(settings));
      assert.deepEqual(port.calls, [{ slug: "join-settings", select: { applicationsOpen: true }, depth: 0, overrideAccess: false }]);
    }
    for (const call of [...list.calls, ...one.calls, ...byId.calls]) assert.equal("user" in call, false, "no user: Payload access applies");
  });
});

// ------------------------------------------------------------------ write path (plan C8)
describe("lib/cms/join-applications.ts submitApplication", () => {
  const value: ApplicationValue = {
    opportunity: 7,
    submittedLocale: "en",
    fullName: "Budi Santoso",
    email: "budi@example.invalid",
    phone: "+62 812-3456-7890",
    city: "Jakarta",
    currentStatus: "professional",
    institution: "Lembaga Contoh",
    fieldOfStudy: "Kebijakan publik",
    motivation: "Motivasi",
    availableFrom: "2027-04-01",
    availabilityDuration: "6 bulan",
    portfolioUrl: null,
    experience: "Peneliti",
    referralSource: null,
  };
  const cv = { data: new Uint8Array(fixturePdf("join write")), name: "budi-santoso-cv-0123456789abcdef01234567.pdf" };

  function fakePort(failAt: "none" | "cv" | "application", deleteFails = false) {
    const creates: FindArgs[] = [];
    const deletes: FindArgs[] = [];
    const port = {
      async create(args: FindArgs) {
        creates.push(args);
        if (args.collection === "application-cvs") {
          if (failAt === "cv") throw new Error("storage down");
          return { id: 41 };
        }
        if (failAt === "application") throw Object.assign(new Error("ValidationError: budi@example.invalid"), { name: "ValidationError" });
        return { id: 99 };
      },
      async delete(args: FindArgs) {
        deletes.push(args);
        if (deleteFails) throw new Error("delete failed");
        return { id: 41 };
      },
    } as unknown as ApplicationWritePort;
    return { port, creates, deletes };
  }

  function quietErrors(t: { mock: { method: (object: object, name: string, impl: (...args: unknown[]) => void) => unknown } }): string[] {
    const lines: string[] = [];
    t.mock.method(console, "error", (...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });
    return lines;
  }

  test("JAU6 success: CV first, then the application pointing to it; both anonymous with overrideAccess false; status and consentAt left to the hook", async (t) => {
    const logged = quietErrors(t);
    const { port, creates, deletes } = fakePort("none");
    await submitApplication(port, value, cv);
    assert.equal(creates.length, 2);
    const [cvCall, applicationCall] = creates as [FindArgs, FindArgs];
    assert.equal(cvCall.collection, "application-cvs");
    assert.equal(cvCall.overrideAccess, false);
    assert.equal("user" in cvCall, false);
    const file = cvCall.file as { data: Buffer; mimetype: string; name: string; size: number };
    assert.equal(file.mimetype, "application/pdf");
    assert.equal(file.name, cv.name);
    assert.equal(file.size, cv.data.length);
    assert.deepEqual(Buffer.from(file.data), Buffer.from(cv.data));
    assert.equal(applicationCall.collection, "applications");
    assert.equal(applicationCall.overrideAccess, false);
    assert.equal("user" in applicationCall, false);
    const data = applicationCall.data as Record<string, unknown>;
    assert.equal(data.cv, 41);
    assert.equal(data.opportunity, 7);
    assert.equal(data.submittedLocale, "en");
    assert.equal(data.availableFrom, "2027-04-01T00:00:00.000Z");
    assert.equal("status" in data, false, "status: the hook sets baru");
    assert.equal("consentAt" in data, false, "consentAt: the hook sets the server time");
    assert.equal(deletes.length, 0);
    assert.deepEqual(logged, []);
  });

  test("JAU6 the application save fails: the new CV is deleted once (overrideAccess true, that id only) and ApplicationSaveError is thrown; the log has no personal data", async (t) => {
    const logged = quietErrors(t);
    const { port, creates, deletes } = fakePort("application");
    await assert.rejects(
      () => submitApplication(port, value, cv),
      (error: unknown) => error instanceof ApplicationSaveError && error.message === "Application could not be saved" && error.cause === undefined,
    );
    assert.equal(creates.length, 2);
    for (const call of creates) assert.equal(call.overrideAccess, false, `${String(call.collection)}: overrideAccess false`);
    assert.deepEqual(deletes, [{ collection: "application-cvs", id: 41, overrideAccess: true }]);
    const text = logged.join("\n");
    for (const secret of [value.email, value.fullName, cv.name, "41"]) assert.equal(text.includes(secret), false, "no personal data or id in the log");
    assert.match(text, /\[join-application\] application save failed: ValidationError/);
  });

  test("JAU6 the CV save fails: no application is written, nothing is deleted; a failed cleanup still ends in ApplicationSaveError", async (t) => {
    quietErrors(t);
    const first = fakePort("cv");
    await assert.rejects(() => submitApplication(first.port, value, cv), ApplicationSaveError);
    assert.deepEqual(first.creates.map((call) => call.collection), ["application-cvs"]);
    assert.equal(first.deletes.length, 0);
    const second = fakePort("application", true);
    await assert.rejects(() => submitApplication(second.port, value, cv), ApplicationSaveError);
    assert.equal(second.deletes.length, 1);
  });
});
