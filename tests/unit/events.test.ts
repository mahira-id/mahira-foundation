import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Access, Field, PayloadRequest } from "payload";
import { isRegistrationUrl, REGISTRATION_URL_MAX_LENGTH, validateEventEnd, validateRegistrationUrl } from "../../lib/events/event-view";
import { PUBLIC_EVENT_READ } from "../../payload/access/public-read";
import { EVENT_TIMEZONES, Events } from "../../payload/collections/Events";
import { validateSlug } from "../../payload/fields/slug";
import { denyPublicFallback } from "../../payload/hooks/deny-public-fallback";
import { fakeReq, fakeUser } from "../helpers/fake-req";

/**
 * Events (M8-02, DECISIONS §2.27): the `events` collection config, its
 * access functions and the pure validators of lib/events/event-view.ts.
 * No database.
 */

const admin = () => fakeReq({ user: fakeUser("admin", 1) });
const editor = () => fakeReq({ user: fakeUser("editor", 2) });
const anonymousRest = () => fakeReq({ payloadAPI: "REST" });
const anonymousLocal = () => fakeReq({ payloadAPI: "local" });

async function run(access: Access | undefined, req: PayloadRequest): Promise<unknown> {
  assert.equal(typeof access, "function", "access function must be defined");
  return (access as Access)({ req } as Parameters<Access>[0]);
}

type NamedField = Field & { name: string; localized?: boolean; required?: boolean };

function field(fields: Field[], name: string): NamedField {
  const found = fields.find((f) => "name" in f && f.name === name);
  assert.ok(found, `field ${name} must exist`);
  return found as NamedField;
}

describe("lib/events/event-view.ts validators", () => {
  test("ETU1 registrationUrl: empty or https accepted; http, javascript:, relative, credentials, spaces and > 500 chars refused", () => {
    for (const value of [undefined, null, ""]) assert.equal(validateRegistrationUrl(value), true, `optional: ${String(value)}`);
    for (const value of ["https://forms.example.org/acara", "https://example.org/a?b=c#d"]) {
      assert.equal(isRegistrationUrl(value), true, value);
      assert.equal(validateRegistrationUrl(value), true, value);
    }
    const atLimit = `https://example.org/${"a".repeat(REGISTRATION_URL_MAX_LENGTH - "https://example.org/".length)}`;
    assert.equal(atLimit.length, 500);
    assert.equal(validateRegistrationUrl(atLimit), true, "500 characters accepted");
    const refused = [
      "http://example.org/acara",
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,hi",
      "/id/events",
      "example.org",
      "https://user:pass@example.org/",
      " https://example.org/",
      "https://example.org/ ",
      `${atLimit}a`,
    ];
    for (const value of refused) {
      assert.equal(isRegistrationUrl(value), false, value);
      assert.equal(typeof validateRegistrationUrl(value), "string", `message for ${value}`);
    }
    assert.match(String(validateRegistrationUrl(`${atLimit}a`)), /500/);
    assert.equal(isRegistrationUrl(42), false);
    assert.equal(typeof validateRegistrationUrl(42), "string");
  });

  test("ETU2 endsAt: optional; not before startsAt; invalid date refused; missing startsAt left to its own check", () => {
    const start = "2026-12-20T02:00:00.000Z";
    for (const value of [undefined, null, ""]) assert.equal(validateEventEnd(value, start), true);
    assert.equal(validateEventEnd(start, start), true, "same instant");
    assert.equal(validateEventEnd("2026-12-20T05:00:00.000Z", start), true);
    assert.equal(validateEventEnd(new Date("2026-12-21T00:00:00.000Z"), new Date(start)), true, "Date objects");
    assert.equal(typeof validateEventEnd("2026-12-20T01:59:59.000Z", start), "string", "before start");
    assert.equal(typeof validateEventEnd("not a date", start), "string", "invalid end");
    assert.equal(validateEventEnd("2026-12-20T01:00:00.000Z", undefined), true, "no start");
    assert.equal(validateEventEnd("2026-12-20T01:00:00.000Z", "x"), true, "invalid start");
  });
});

describe("payload/collections/Events.ts", () => {
  test("ETU3 access: staff read all; anonymous Local API = published only; REST, GraphQL and others denied; delete Admin only", async () => {
    const read = Events.access?.read;
    assert.equal(await run(read, admin()), true);
    assert.equal(await run(read, editor()), true);
    assert.deepEqual(await run(read, anonymousLocal()), PUBLIC_EVENT_READ);
    assert.deepEqual(PUBLIC_EVENT_READ, { _status: { equals: "published" } });
    assert.equal(await run(read, anonymousRest()), false);
    assert.equal(await run(read, fakeReq({ payloadAPI: "GraphQL" })), false);
    assert.equal(await run(read, fakeReq({ user: fakeUser("superuser", 3), payloadAPI: "local" })), false, "unknown role, even via Local API");
    assert.equal(await run(read, fakeReq({ user: fakeUser("editor", 4, "members"), payloadAPI: "local" })), false, "other auth collection");
    for (const operation of ["create", "update", "readVersions"] as const) {
      const access = Events.access?.[operation];
      assert.equal(await run(access, admin()), true, `${operation} admin`);
      assert.equal(await run(access, editor()), true, `${operation} editor (DEC-016)`);
      for (const req of [anonymousLocal(), anonymousRest(), fakeReq({ user: fakeUser("superuser", 3) })]) {
        assert.equal(await run(access, req), false, `${operation} denied`);
      }
    }
    const remove = Events.access?.delete;
    assert.equal(await run(remove, admin()), true, "delete admin");
    for (const req of [editor(), anonymousLocal(), anonymousRest()]) assert.equal(await run(remove, req), false, "delete: Admin only");
    assert.deepEqual(Events.hooks?.beforeOperation, [denyPublicFallback]);
  });

  test("ETU3b config: slug, drafts + 25 versions, localized vs shared fields, timezone per event, validators", () => {
    assert.equal(Events.slug, "events");
    assert.deepEqual(Events.versions, { drafts: true, maxPerDoc: 25 });
    assert.equal(Events.admin?.useAsTitle, "title");
    assert.deepEqual(Events.admin?.defaultColumns, ["title", "startsAt", "_status", "enReady", "updatedAt"]);
    const fields = Events.fields;
    assert.deepEqual(
      fields.map((f) => ("name" in f ? f.name : f.type)),
      ["title", "slug", "summary", "sections", "startsAt", "endsAt", "location", "registrationUrl", "image", "enReady"],
    );
    for (const name of ["title", "slug", "summary", "sections", "location"]) assert.equal(field(fields, name).localized, true, `${name} localized`);
    for (const name of ["startsAt", "endsAt", "registrationUrl", "image", "enReady"]) assert.notEqual(field(fields, name).localized, true, `${name} shared`);
    for (const name of ["title", "slug", "summary", "startsAt"]) assert.equal(field(fields, name).required, true, `${name} required`);

    const slug = field(fields, "slug") as NamedField & { unique?: boolean; validate?: unknown };
    assert.equal(slug.unique, true);
    assert.equal(slug.validate, validateSlug);

    const startsAt = field(fields, "startsAt") as NamedField & { timezone?: unknown; admin?: { date?: { pickerAppearance?: string } } };
    assert.deepEqual(startsAt.timezone, { supportedTimezones: EVENT_TIMEZONES, defaultTimezone: "Asia/Jakarta", required: true });
    assert.deepEqual(
      EVENT_TIMEZONES.map((zone) => zone.value),
      ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"],
    );
    assert.equal(startsAt.admin?.date?.pickerAppearance, "dayAndTime");

    const image = field(fields, "image") as NamedField & { relationTo?: string; admin?: { description?: string } };
    assert.equal(image.relationTo, "media");
    assert.match(String(image.admin?.description), /1350 × 1080/);

    const url = field(fields, "registrationUrl") as NamedField & { validate?: (value: unknown) => unknown };
    assert.equal(url.validate?.("http://example.org") !== true, true, "registrationUrl uses the https validator");
    assert.equal(url.validate?.("https://example.org"), true);
  });
});
