import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import type { Access, Field, Payload, PayloadRequest } from "payload";
import { EVENT_DETAIL_SELECT, EVENT_POPULATE, EVENT_SELECT, findPublicEvent, findPublicEventById, findPublicEvents } from "../../lib/cms/events-query";
import { isRegistrationUrl, REGISTRATION_URL_MAX_LENGTH, validateEventEnd, validateRegistrationUrl } from "../../lib/events/event-fields";
import {
  comingSoonCount,
  DEFAULT_EVENT_TIME_ZONE,
  EVENT_ZONE_LABELS,
  eventPath,
  eventsPath,
  eventTimeZone,
  formatEventWhen,
  isEventVisible,
  splitEvents,
  toEventCard,
  toEventPage,
  type EventDoc,
} from "../../lib/events/event-view";
import { dictionaries } from "../../lib/i18n/dictionaries";
import { sitemapEntries } from "../../lib/seo/metadata";
import { PUBLIC_EVENT_READ } from "../../payload/access/public-read";
import { EVENT_TIMEZONES, Events } from "../../payload/collections/Events";
import { validateSlug } from "../../payload/fields/slug";
import { denyPublicFallback } from "../../payload/hooks/deny-public-fallback";
import { fakeReq, fakeUser } from "../helpers/fake-req";

/**
 * Events (M8-02, DECISIONS §2.27): the `events` collection config, its
 * access functions, the pure validators of lib/events/event-fields.ts, the
 * view model of lib/events/event-view.ts and the anonymous reads of
 * lib/cms/events-query.ts. No database.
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

describe("lib/events/event-fields.ts validators", () => {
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
    assert.match(String(image.admin?.description), /1080 × 1350/);
    assert.match(String(image.admin?.description), /potret 4:5/);
    assert.doesNotMatch(String(image.admin?.description), /1350 × 1080/);

    const url = field(fields, "registrationUrl") as NamedField & { validate?: (value: unknown) => unknown };
    assert.equal(url.validate?.("http://example.org") !== true, true, "registrationUrl uses the https validator");
    assert.equal(url.validate?.("https://example.org"), true);
  });
});

const NOW = Date.parse("2027-01-11T05:00:00.000Z");
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

function eventDoc(overrides: Partial<EventDoc> = {}): EventDoc {
  return {
    id: 1,
    title: "Diskusi Publik Energi",
    slug: "diskusi-publik-energi",
    summary: "Ringkasan acara.\n\nParagraf kedua.",
    startsAt: iso(NOW + 24 * HOUR),
    startsAt_tz: "Asia/Jakarta",
    endsAt: null,
    location: "Jakarta",
    registrationUrl: "https://forms.example.org/acara",
    image: null,
    enReady: false,
    _status: "published",
    updatedAt: "2026-12-15T00:00:00.000Z",
    ...overrides,
  };
}

describe("lib/events/event-view.ts", () => {
  test("ETU4 visibility: published, title, summary, valid slug and startsAt in the locale; EN also needs enReady", () => {
    assert.equal(isEventVisible(eventDoc(), "id"), true);
    assert.equal(isEventVisible(eventDoc(), "en"), false, "EN without Versi EN siap tayang");
    assert.equal(isEventVisible(eventDoc({ enReady: true }), "en"), true, "EN with the box");
    assert.equal(isEventVisible(null, "id"), false);
    const hidden: Array<[string, Partial<EventDoc>]> = [
      ["draft", { _status: "draft" }],
      ["no status", { _status: null }],
      ["no title in this locale", { title: null }],
      ["blank title", { title: "  " }],
      ["no summary in this locale", { summary: null }],
      ["no slug in this locale", { slug: null }],
      ["invalid slug", { slug: "Diskusi Publik" }],
      ["no start", { startsAt: null }],
      ["invalid start", { startsAt: "not a date" }],
    ];
    for (const [label, overrides] of hidden) {
      assert.equal(isEventVisible(eventDoc(overrides), "id"), false, label);
      assert.equal(isEventVisible(eventDoc({ ...overrides, enReady: true }), "en"), false, `${label} (EN)`);
    }
  });

  test("ETU5 split at now by endsAt ?? startsAt: ongoing is upcoming; upcoming soonest first, past newest first; invisible left out", () => {
    const docs = [
      eventDoc({ id: 1, slug: "lampau-lama", startsAt: iso(NOW - 72 * HOUR) }),
      eventDoc({ id: 2, slug: "berlangsung", startsAt: iso(NOW - 2 * HOUR), endsAt: iso(NOW + HOUR) }),
      eventDoc({ id: 3, slug: "nanti", startsAt: iso(NOW + 48 * HOUR) }),
      eventDoc({ id: 4, slug: "besok", startsAt: iso(NOW + 24 * HOUR) }),
      eventDoc({ id: 5, slug: "baru-selesai", startsAt: iso(NOW - 3 * HOUR), endsAt: iso(NOW - HOUR) }),
      eventDoc({ id: 6, slug: "tepat-sekarang", startsAt: iso(NOW) }),
      eventDoc({ id: 7, slug: "akhir-tidak-sah", startsAt: iso(NOW - HOUR), endsAt: iso(NOW - 2 * HOUR) }),
      eventDoc({ id: 8, slug: "draf", _status: "draft", startsAt: iso(NOW + HOUR) }),
      eventDoc({ id: 9, slug: "besok-juga", startsAt: iso(NOW + 24 * HOUR) }),
    ];
    const { upcoming, past } = splitEvents(docs, "id", NOW);
    assert.deepEqual(upcoming.map((card) => card.slug), ["berlangsung", "tepat-sekarang", "besok", "besok-juga", "nanti"]);
    assert.deepEqual(past.map((card) => card.slug), ["akhir-tidak-sah", "baru-selesai", "lampau-lama"]);
    assert.equal(upcoming.every((card) => card.upcoming), true);
    assert.equal(past.every((card) => !card.upcoming), true);
    assert.equal(past[0]?.endsAt, null, "an end before the start is dropped");
    const en = splitEvents(docs.map((doc) => ({ ...doc, enReady: doc.id === 3 })), "en", NOW);
    assert.deepEqual([...en.upcoming, ...en.past].map((card) => card.slug), ["nanti"], "EN shows only enReady events");
    assert.equal(upcoming[0]?.href, "/id/events/berlangsung");
    assert.equal(en.upcoming[0]?.href, "/en/events/nanti");
  });

  test("ETU6 formatEventWhen: date and time in the event's zone with WIB, WITA or WIT, ID and EN", () => {
    const start = "2027-01-11T02:00:00.000Z";
    const cases: Array<[Parameters<typeof formatEventWhen>[3], string, string]> = [
      ["Asia/Jakarta", "Senin, 11 Januari 2027, 09.00 WIB", "Monday, 11 January 2027, 09:00 WIB"],
      ["Asia/Makassar", "Senin, 11 Januari 2027, 10.00 WITA", "Monday, 11 January 2027, 10:00 WITA"],
      ["Asia/Jayapura", "Senin, 11 Januari 2027, 11.00 WIT", "Monday, 11 January 2027, 11:00 WIT"],
    ];
    for (const [zone, id, en] of cases) {
      assert.equal(formatEventWhen("id", start, null, zone), id, `${zone} id`);
      assert.equal(formatEventWhen("en", start, undefined, zone), en, `${zone} en`);
    }
    assert.equal(formatEventWhen("id", start, "2027-01-11T05:00:00.000Z", "Asia/Jakarta"), "Senin, 11 Januari 2027, 09.00–12.00 WIB");
    assert.equal(formatEventWhen("en", start, "2027-01-11T05:00:00.000Z", "Asia/Jakarta"), "Monday, 11 January 2027, 09:00–12:00 WIB");
    assert.equal(
      formatEventWhen("id", start, "2027-01-12T10:00:00.000Z", "Asia/Jakarta"),
      "Senin, 11 Januari 2027, 09.00 – Selasa, 12 Januari 2027, 17.00 WIB",
    );
    assert.equal(
      formatEventWhen("id", "2027-01-11T14:00:00.000Z", "2027-01-11T16:00:00.000Z", "Asia/Jayapura"),
      "Senin, 11 Januari 2027, 23.00 – Selasa, 12 Januari 2027, 01.00 WIT",
      "the day boundary is the event's zone",
    );
    assert.equal(formatEventWhen("id", start, start, "Asia/Jakarta"), "Senin, 11 Januari 2027, 09.00 WIB", "end = start");
    assert.equal(formatEventWhen("id", start, "2027-01-11T01:00:00.000Z", "Asia/Jakarta"), "Senin, 11 Januari 2027, 09.00 WIB", "end before start");
    assert.equal(formatEventWhen("id", "x", null, "Asia/Jakarta"), "");

    assert.deepEqual(Object.keys(EVENT_ZONE_LABELS), EVENT_TIMEZONES.map((zone) => zone.value), "labels for every zone of the collection");
    for (const zone of EVENT_TIMEZONES) assert.equal(zone.label.startsWith(`${EVENT_ZONE_LABELS[zone.value as keyof typeof EVENT_ZONE_LABELS]} (`), true, zone.value);
    assert.equal(eventTimeZone("Asia/Makassar"), "Asia/Makassar");
    for (const value of [null, undefined, "", "Europe/Berlin", "toString"]) assert.equal(eventTimeZone(value), DEFAULT_EVENT_TIME_ZONE, String(value));
    const card = toEventCard(eventDoc({ startsAt: start, startsAt_tz: "Asia/Jayapura" }), "en", NOW);
    assert.equal(card.when, "Monday, 11 January 2027, 11:00 WIT");
    assert.equal(card.zoneLabel, "WIT");
    assert.equal(card.startsAt, start);
  });

  test("ETU7 comingSoonCount pads the upcoming grid up to four cards", () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(comingSoonCount), [4, 3, 2, 1, 0, 0]);
  });

  test("ETU9 card and page: one-line summary, image only from an image Media, registration link only while upcoming and https", () => {
    const image = { url: "/api/media/file/acara.jpg", alt: "Poster", mimeType: "image/jpeg", width: 1080, height: 1350 };
    const card = toEventCard(eventDoc({ image }), "id", NOW);
    assert.equal(card.summary, "Ringkasan acara. Paragraf kedua.");
    assert.deepEqual(card.image, { url: image.url, alt: "Poster", width: 1080, height: 1350 });
    assert.equal(card.location, "Jakarta");
    assert.equal(toEventCard(eventDoc({ image: 7 }), "id", NOW).image, null, "an unpopulated id");
    assert.equal(toEventCard(eventDoc({ image: { ...image, mimeType: "application/pdf" } }), "id", NOW).image, null, "not an image");
    assert.equal(toEventCard(eventDoc({ location: " " }), "id", NOW).location, null);

    const page = toEventPage(eventDoc({ sections: [{ label: "Agenda", body: "Pembukaan.\n\nDiskusi." }, { body: "tanpa judul" }] }), "id", NOW);
    assert.equal(page.registrationUrl, "https://forms.example.org/acara");
    assert.deepEqual(page.intro, ["Ringkasan acara.", "Paragraf kedua."]);
    assert.equal(page.sections.length, 1, "a section without label or heading is dropped");
    assert.deepEqual(page.sections[0]?.body, ["Pembukaan.", "Diskusi."]);
    assert.equal(page.locale, "id");
    const past = toEventPage(eventDoc({ startsAt: iso(NOW - 48 * HOUR) }), "id", NOW);
    assert.equal(past.upcoming, false);
    assert.equal(past.registrationUrl, null, "no registration link once the event is past");
    for (const registrationUrl of [null, "", "http://forms.example.org/acara", "javascript:alert(1)"]) {
      assert.equal(toEventPage(eventDoc({ registrationUrl }), "id", NOW).registrationUrl, null, String(registrationUrl));
    }
    assert.equal(toEventPage(eventDoc({ startsAt: iso(NOW - HOUR), endsAt: iso(NOW + HOUR) }), "id", NOW).registrationUrl, "https://forms.example.org/acara", "ongoing");

    assert.equal(eventsPath("en"), "/en/events");
    assert.equal(eventPath("id", "diskusi"), "/id/events/diskusi");
    assert.deepEqual(
      sitemapEntries([], [], undefined, {
        indexes: [
          { locale: "id", lastModified: "2026-12-15T00:00:00.000Z" },
          { locale: "en", lastModified: null },
        ],
        events: [{ locale: "id", slug: "diskusi", lastModified: "2026-12-14T00:00:00.000Z" }],
      }).slice(4),
      [
        { url: "https://mahira.id/id/events", lastModified: "2026-12-15T00:00:00.000Z" },
        { url: "https://mahira.id/en/events" },
        { url: "https://mahira.id/id/events/diskusi", lastModified: "2026-12-14T00:00:00.000Z" },
      ],
      "sitemap: both indexes, then the event pages",
    );
    assert.deepEqual(sitemapEntries(null, [], undefined, { indexes: [{ locale: "id", lastModified: null }], events: [] }), [{ url: "https://mahira.id/" }, { url: "https://mahira.id/en" }], "CMS off: only the homepages");
  });
});

describe("event image frame and placeholder words (DECISIONS §2.27, Owner answers 1 and 4 of 2026-12-16)", () => {
  const source = (...parts: string[]) => readFileSync(path.join(import.meta.dirname, "..", "..", ...parts), "utf8");
  test("ETU11 the event image, its placeholder and the skeleton cards use the portrait 1080:1350 frame, never the old 1350:1080", () => {
    for (const file of [["components", "events", "event-image.tsx"], ["components", "events", "event-grid.tsx"]]) {
      const text = source(...file);
      assert.equal(text.includes("aspect-[1080/1350]"), true, `${file.join("/")}: portrait frame`);
      assert.equal(text.includes("aspect-[1350/1080]"), false, `${file.join("/")}: no landscape frame`);
    }
    assert.equal(source("components", "events", "event-image.tsx").match(/aspect-\[1080\/1350\]/g)?.length, 2, "image and placeholder");
  });
  test("ETU12 the placeholder words: Segera Hadir on Indonesian pages, Coming Soon on English ones, no lang=en marker on the Indonesian cards", () => {
    assert.equal(dictionaries.id.events.comingSoon, "Segera Hadir");
    assert.equal(dictionaries.en.events.comingSoon, "Coming Soon");
    assert.match(dictionaries.id.events.comingSoonNote, /Segera Hadir/);
    assert.equal(dictionaries.id.events.comingSoonNote.includes("Coming Soon"), false);
    assert.match(dictionaries.en.events.comingSoonNote, /Coming Soon/);
    assert.equal(/lang=/.test(source("components", "events", "event-grid.tsx").replace(/\/\*[\s\S]*?\*\//g, "")), false, "no lang attribute on the placeholder cards");
  });
});
type FindArgs = Record<string, unknown>;

function recordingFind(docs: unknown[]) {
  const calls: FindArgs[] = [];
  const find = async (args: FindArgs) => {
    calls.push(args);
    return { docs };
  };
  return { payload: { find } as unknown as Pick<Payload, "find">, calls };
}

describe("lib/cms/events-query.ts", () => {
  test("ETU8 reads are anonymous: overrideAccess false, draft false, fallbackLocale false, no user, this locale; cover fields only", async () => {
    const anonymous = { fallbackLocale: false, draft: false, overrideAccess: false };
    const populate = { media: { url: true, alt: true, width: true, height: true, mimeType: true } };
    assert.deepEqual(EVENT_POPULATE, populate);
    assert.equal("sections" in EVENT_SELECT, false, "the index does not read sections");
    assert.equal(EVENT_SELECT.startsAt_tz, true, "the timezone is read");
    assert.equal(EVENT_DETAIL_SELECT.sections, true);

    const list = recordingFind([{ id: 1 }]);
    assert.deepEqual(await findPublicEvents(list.payload, "en"), [{ id: 1 }]);
    assert.deepEqual(list.calls, [
      { collection: "events", select: EVENT_SELECT, populate, sort: "id", depth: 1, pagination: false, locale: "en", ...anonymous },
    ]);

    const one = recordingFind([]);
    assert.equal(await findPublicEvent(one.payload, "id", "diskusi"), null);
    assert.deepEqual(one.calls, [
      { collection: "events", where: { slug: { equals: "diskusi" } }, select: EVENT_DETAIL_SELECT, populate, limit: 1, depth: 1, locale: "id", ...anonymous },
    ]);

    const byId = recordingFind([{ id: 5 }]);
    assert.deepEqual(await findPublicEventById(byId.payload, 5, "en"), { id: 5 });
    assert.deepEqual(byId.calls, [
      { collection: "events", where: { id: { equals: 5 } }, select: EVENT_SELECT, populate, limit: 1, depth: 1, locale: "en", ...anonymous },
    ]);
    for (const call of [...list.calls, ...one.calls, ...byId.calls]) assert.equal("user" in call, false, "no user: Payload access applies");
  });
});
