import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { Payload } from "payload";
import type { Event } from "../../payload/payload-types";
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
  totalOf,
} from "../helpers/fixtures";
import { assertServerUp, getPage, login, pageFact, rest, restFact, type PageResult } from "../helpers/http";
import { closeTestPayload, getTestPayload } from "../helpers/payload";
import { assertNotFoundPage, decodeAmp, robotsContent } from "../helpers/publication-pages";

/**
 * Events (M8-02, DECISIONS §2.27) against `next start` with the full env
 * (bun run test:integration): `/{locale}/events` and
 * `/{locale}/events/{slug}` from the `events` collection. An event shows in
 * a locale only when published with that locale's title, summary and slug
 * (EN also "Versi EN siap tayang"); upcoming or past comes from the dates at
 * request time (an event still running is upcoming); the grid is padded with
 * "Coming Soon" cards up to four; the registration link is external and only
 * offered while the event is upcoming; times are shown in the event's own
 * zone with its label; anonymous REST/GraphQL is denied.
 *
 * Fixture text only: "[FIXTURE] test events …", slugs `fixture-test-events-…`,
 * Editor fixture-test-events-editor@example.invalid (token never printed).
 * Fixture dates are fixed far in the past (2000-2001) or the future (2098),
 * so upcoming/past never depends on the run date. The Owner guard runs before
 * any write and after cleanup. Checks that need an empty events table are
 * skipped with an OBSERVED note when a real event exists.
 */
type Locale = "id" | "en";
const AREA = "events";
const LABEL = areaLabel(AREA);
const PREFIX = areaPrefix(AREA);
const EDITOR_EMAIL = areaEmail(AREA, "editor");
const SITE = "https://mahira.id";
const REGISTER_URL = "https://example.invalid/daftar-acara-satu";
const PAST_REGISTER_URL = "https://example.invalid/daftar-acara-lalu";

const fx = (locale: Locale, tag: string, part: string) => `${LABEL}${locale} ${tag} ${part}`;
type Fixture = {
  tag: string;
  slug: Record<Locale, string>;
  /** Locales that have their own title, summary and slug. */
  locales: Locale[];
  /** EN box "Versi EN siap tayang". */
  enReady: boolean;
  data: Partial<Event> & Pick<Event, "startsAt">;
  status: "published" | "draft";
};
/**
 * - one: upcoming, ID + EN, Makassar (WITA), 10.00-13.00, with a registration link and a place.
 * - two: upcoming, ID only, Jayapura (WIT), 09.30, no registration link.
 * - run: started in 2001 and runs until 2098 = upcoming, ID + EN, default zone (WIB) 07.00.
 * - old: past, ID + EN, with a registration link that must not show.
 * - noready: past, EN texts exist but the EN box is not checked.
 * - draft: a draft, never shown.
 */
const FIXTURES: Fixture[] = [
  {
    tag: "one",
    slug: { id: `${PREFIX}acara-satu`, en: `${PREFIX}event-one` },
    locales: ["id", "en"],
    enReady: true,
    status: "published",
    data: { startsAt: "2098-03-10T02:00:00.000Z", startsAt_tz: "Asia/Makassar", endsAt: "2098-03-10T05:00:00.000Z", registrationUrl: REGISTER_URL },
  },
  {
    tag: "two",
    slug: { id: `${PREFIX}acara-dua`, en: `${PREFIX}event-two` },
    locales: ["id"],
    enReady: false,
    status: "published",
    data: { startsAt: "2098-02-01T00:30:00.000Z", startsAt_tz: "Asia/Jayapura" },
  },
  {
    tag: "run",
    slug: { id: `${PREFIX}acara-berjalan`, en: `${PREFIX}event-running` },
    locales: ["id", "en"],
    enReady: true,
    status: "published",
    data: { startsAt: "2001-01-01T00:00:00.000Z", endsAt: "2098-12-31T00:00:00.000Z", registrationUrl: REGISTER_URL },
  },
  {
    tag: "old",
    slug: { id: `${PREFIX}acara-lalu`, en: `${PREFIX}event-past` },
    locales: ["id", "en"],
    enReady: true,
    status: "published",
    data: { startsAt: "2001-05-05T03:00:00.000Z", registrationUrl: PAST_REGISTER_URL },
  },
  {
    tag: "noready",
    slug: { id: `${PREFIX}acara-belum-en`, en: `${PREFIX}event-no-en` },
    locales: ["id", "en"],
    enReady: false,
    status: "published",
    data: { startsAt: "2000-05-05T03:00:00.000Z" },
  },
  {
    tag: "draft",
    slug: { id: `${PREFIX}acara-draf`, en: `${PREFIX}event-draft` },
    locales: ["id", "en"],
    enReady: true,
    status: "draft",
    data: { startsAt: "2098-06-06T03:00:00.000Z" },
  },
];
const byTag = (tag: string) => FIXTURES.find((fixture) => fixture.tag === tag) as Fixture;
const title = (locale: Locale, tag: string) => fx(locale, tag, "title");

// ---------------------------------------------------------------- HTML readers
type Attributes = Record<string, string>;
function attributes(tag: string): Attributes {
  const out: Attributes = {};
  for (const match of tag.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) out[(match[1] as string).toLowerCase()] = decodeAmp(match[2] as string);
  return out;
}
function tags(html: string, name: "link" | "a" | "ul" | "li"): Attributes[] {
  return [...html.matchAll(new RegExp(`<${name}\\s[^>]*>`, "g"))].map((match) => attributes(match[0]));
}
function canonicals(html: string): string[] {
  return tags(html, "link")
    .filter((tag) => tag.rel === "canonical")
    .map((tag) => tag.href ?? "");
}
function hreflangs(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const tag of tags(html, "link")) if (tag.rel === "alternate" && tag.hreflang) out[tag.hreflang] = tag.href ?? "";
  return out;
}
/** Event slugs of the cards, in document order: upcoming grid first, then the past section. */
function cardSlugs(html: string): { upcoming: string[]; past: string[] } {
  const marker = html.indexOf("data-event-past");
  const split = (part: string) => [...part.matchAll(/data-event-slug="([^"]+)"/g)].map((match) => match[1] as string);
  return marker === -1 ? { upcoming: split(html), past: [] } : { upcoming: split(html.slice(0, marker)), past: split(html.slice(marker)) };
}
function comingSoonCards(html: string): number {
  return [...html.matchAll(/<li\s[^>]*data-event-coming-soon[^>]*>/g)].length;
}
/** `data-event-status` of the card with this slug. */
function cardStatus(html: string, slug: string): string | undefined {
  const match = new RegExp(`<article[^>]*data-event-slug="${slug}"[^>]*data-event-status="([^"]+)"`).exec(html);
  return match?.[1];
}

describe("Events (M8-02: collection, index, pages, Coming Soon, registration link, time zones, SEO, sitemap)", () => {
  let payload: Payload | undefined;
  let editorToken: string | undefined;
  /** True when a real event already exists (checks that need an empty table are skipped). */
  let realEvents = false;
  const ids = new Map<string, number>();

  function p(): Payload {
    if (!payload) throw new Error("Payload not initialised (before hook failed)");
    return payload;
  }
  function editor(): string {
    if (!editorToken) throw new Error("editor login failed (before hook)");
    return editorToken;
  }
  function id(tag: string): number {
    const value = ids.get(tag);
    if (value === undefined) throw new Error(`fixture ${tag} missing (the setup test failed)`);
    return value;
  }
  const indexPage = (locale: Locale) => getPage(`/${locale}/events`);
  const eventPage = (locale: Locale, tag: string) => getPage(`/${locale}/events/${byTag(tag).slug[locale]}`);
  async function sitemapLocs(): Promise<string[]> {
    const result = await getPage("/sitemap.xml");
    assert.equal(result.status, 200, `GET /sitemap.xml ${pageFact(result)}`);
    return [...result.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1] as string);
  }
  /** Anonymous Local API read as public code does it, also with `draft: true` (public code never passes it). */
  async function anonymousIds(locale: Locale, draft: boolean): Promise<number[]> {
    const result = await p().find({ collection: "events", locale, fallbackLocale: false, draft, depth: 0, pagination: false, overrideAccess: false });
    return result.docs.map((doc) => doc.id);
  }

  before(async (t) => {
    payload = await getTestPayload();
    hookNote(t, `cleanup at start removed ${formatCounts(await cleanupArea(payload, AREA))}`);
    await assertOwnerIntact(payload);
    await assertServerUp();
    realEvents = (await anonymousIds("id", false)).length > 0 || (await anonymousIds("en", false)).length > 0;
    hookNote(t, `real visible events at start: ${realEvents}`);
    const secret = randomPassword();
    await p().create({ collection: "users", data: { email: EDITOR_EMAIL, password: secret, role: "editor" }, overrideAccess: true });
    editorToken = await login(EDITOR_EMAIL, secret);
  });
  after(async (t) => {
    try {
      if (payload) {
        hookNote(t, `cleanup at end removed ${formatCounts(await cleanupArea(payload, AREA))}`);
        await assertOwnerIntact(payload);
        const left = await countLeftovers(payload, AREA);
        if (totalOf(left) !== 0) throw new Error(`fixtures left after cleanup: ${formatCounts(left)}`);
      }
    } finally {
      await closeTestPayload(payload);
    }
  });

  test("ET7a no event at all: both indexes answer 200 with four placeholder cards (Segera Hadir on /id, Coming Soon on /en, no lang marker), the note, no card and no past section; indexable", async (t) => {
    if (realEvents) {
      t.skip("OBSERVED: a real event exists, the empty state cannot be checked");
      return;
    }
    for (const locale of ["id", "en"] as const) {
      const result = await indexPage(locale);
      assert.equal(result.status, 200, `/${locale}/events ${pageFact(result)}`);
      assert.equal(comingSoonCards(result.body), 4, `/${locale}/events: Coming Soon cards`);
      assert.equal(result.body.includes("data-event-card"), false, `/${locale}/events: an event card`);
      assert.equal(result.body.includes("data-event-past"), false, `/${locale}/events: a past section`);
      assert.equal(result.body.includes("data-event-coming-soon-note"), true, `/${locale}/events: the note next to the placeholder cards`);
      const words = locale === "id" ? "Segera Hadir" : "Coming Soon";
      const other = locale === "id" ? "Coming Soon" : "Segera Hadir";
      assert.equal(result.body.includes(words), true, `/${locale}/events: the words ${words}`);
      assert.equal(result.body.includes(other), false, `/${locale}/events: the other locale's words ${other}`);
      assert.equal(/<li[^>]*data-event-coming-soon[^>]*lang=/.test(result.body), false, `/${locale}/events: no lang marker on the placeholder`);
      assert.equal(robotsContent(result.body)?.includes("noindex") ?? false, false, `/${locale}/events: robots ${robotsContent(result.body)}`);
      assert.equal(result.body.includes("data-events-error"), false, `/${locale}/events: error state`);
    }
  });

  test("ET0 setup: the fixture events are created (ID first, then the EN texts), the draft stays a draft", async () => {
    for (const fixture of FIXTURES) {
      const published = fixture.status === "published";
      const base = {
        title: title("id", fixture.tag),
        slug: fixture.slug.id,
        summary: fx("id", fixture.tag, "ringkasan"),
        location: fx("id", fixture.tag, "tempat"),
        ...fixture.data,
        _status: fixture.status,
      } as Omit<Event, "id" | "createdAt" | "updatedAt">;
      const created = await p().create({ collection: "events", locale: "id", data: base, draft: !published, depth: 0, overrideAccess: true });
      ids.set(fixture.tag, created.id);
      if (fixture.locales.includes("en")) {
        await p().update({
          collection: "events",
          id: created.id,
          locale: "en",
          data: { title: title("en", fixture.tag), slug: fixture.slug.en, summary: fx("en", fixture.tag, "summary"), location: fx("en", fixture.tag, "place"), _status: fixture.status },
          draft: !published,
          depth: 0,
          overrideAccess: true,
        });
      }
      if (fixture.enReady) {
        await p().update({ collection: "events", id: created.id, locale: "id", data: { enReady: true, _status: fixture.status }, draft: !published, depth: 0, overrideAccess: true });
      }
    }
    assert.equal(ids.size, FIXTURES.length);
  });

  test("ET1 a draft is never shown: not on the index, its page is not found, not in the sitemap, not in the anonymous Local API", async () => {
    for (const locale of ["id", "en"] as const) {
      const index = await indexPage(locale);
      assert.equal(index.body.includes(title(locale, "draft")), false, `/${locale}/events shows the draft`);
      assert.equal(cardSlugs(index.body).upcoming.includes(byTag("draft").slug[locale]), false, `/${locale}/events lists the draft slug`);
      assertNotFoundPage(await eventPage(locale, "draft"), `/${locale}/events/<draft>`, locale);
    }
    assert.equal((await sitemapLocs()).some((loc) => loc.includes(byTag("draft").slug.id) || loc.includes(byTag("draft").slug.en)), false, "draft in the sitemap");
    assert.equal((await anonymousIds("id", true)).includes(id("draft")), false, "anonymous Local API with draft:true returns the draft");
    assert.equal((await anonymousIds("id", false)).includes(id("draft")), false, "anonymous Local API returns the draft");
  });

  test("ET2 an ID-only event is absent in EN; EN texts without the EN box stay hidden; both show in ID", async () => {
    const en = await indexPage("en");
    const enSlugs = [...cardSlugs(en.body).upcoming, ...cardSlugs(en.body).past];
    assert.equal(enSlugs.includes(byTag("two").slug.id), false, "ID-only slug in EN");
    assert.equal(enSlugs.includes(byTag("two").slug.en), false, "an EN slug of an event without EN texts");
    assert.equal(enSlugs.includes(byTag("noready").slug.en), false, "event without the EN box in EN");
    assert.equal(en.body.includes(title("id", "two")), false, "ID title in the EN index (no silent wrong-language fallback)");
    assert.equal(en.body.includes(title("en", "noready")), false, "EN title of an event without the EN box");
    assertNotFoundPage(await getPage(`/en/events/${byTag("two").slug.id}`), "/en/events/<id-only slug>", "en");
    assertNotFoundPage(await eventPage("en", "noready"), "/en/events/<no EN box>", "en");
    assertNotFoundPage(await getPage(`/en/events/${byTag("one").slug.id}`), "/en/events/<ID slug of a bilingual event>", "en");
    assertNotFoundPage(await getPage(`/id/events/${byTag("one").slug.en}`), "/id/events/<EN slug>", "id");
    const id1 = await indexPage("id");
    const idSlugs = [...cardSlugs(id1.body).upcoming, ...cardSlugs(id1.body).past];
    for (const tag of ["one", "two", "run", "old", "noready"]) assert.equal(idSlugs.includes(byTag(tag).slug.id), true, `${tag} missing in ID`);
    const en1 = cardSlugs(en.body);
    for (const tag of ["one", "run", "old"]) assert.equal([...en1.upcoming, ...en1.past].includes(byTag(tag).slug.en), true, `${tag} missing in EN`);
  });

  test("ET3 upcoming events first by start, then the past section newest first", async () => {
    const id1 = cardSlugs((await indexPage("id")).body);
    assert.deepEqual(id1.upcoming, [byTag("run").slug.id, byTag("two").slug.id, byTag("one").slug.id], "ID upcoming order");
    assert.deepEqual(id1.past, [byTag("old").slug.id, byTag("noready").slug.id], "ID past order");
    const en = cardSlugs((await indexPage("en")).body);
    assert.deepEqual(en.upcoming, [byTag("run").slug.en, byTag("one").slug.en], "EN upcoming order");
    assert.deepEqual(en.past, [byTag("old").slug.en], "EN past order");
  });

  test("ET4 an event that started in the past and has not ended is upcoming (card and page)", async () => {
    const index = await indexPage("id");
    assert.equal(cardStatus(index.body, byTag("run").slug.id), "upcoming", "running event status");
    assert.equal(cardStatus(index.body, byTag("old").slug.id), "past", "old event status");
    const page = await eventPage("id", "run");
    assert.equal(page.status, 200, `running event ${pageFact(page)}`);
    assert.equal(page.body.includes('data-event-page="upcoming"'), true, "running event page status");
    assert.equal(page.body.includes("data-event-register"), true, "running event offers its registration link");
  });

  test("ET5 a past event has no registration link, shows the past label and keeps its page", async () => {
    for (const locale of ["id", "en"] as const) {
      const page = await eventPage(locale, "old");
      assert.equal(page.status, 200, `/${locale} past event ${pageFact(page)}`);
      assert.equal(page.body.includes('data-event-page="past"'), true, `/${locale} past event page status`);
      assert.equal(page.body.includes("data-event-register"), false, `/${locale} past event has a registration link`);
      assert.equal(page.body.includes(PAST_REGISTER_URL), false, `/${locale} past event leaks the URL`);
      assert.equal(page.body.includes("data-event-ended"), true, `/${locale} past label`);
      assert.equal(page.body.includes(locale === "id" ? "Acara telah berlangsung" : "This event has ended"), true, `/${locale} past label text`);
    }
  });

  test("ET6 the registration link of an upcoming event is the stored https URL with rel noopener noreferrer; an event without one has none", async () => {
    for (const locale of ["id", "en"] as const) {
      const page = await eventPage(locale, "one");
      assert.equal(page.status, 200, `/${locale} event ${pageFact(page)}`);
      const links = tags(page.body, "a").filter((tag) => "data-event-register" in tag);
      assert.equal(links.length, 1, `/${locale} registration links`);
      const link = links[0] as Attributes;
      assert.equal(link.href, REGISTER_URL, `/${locale} registration href`);
      assert.equal(link.rel, "noopener noreferrer", `/${locale} registration rel`);
      assert.equal(page.body.includes("<form"), false, `/${locale} event page has a form (no on-site registration)`);
    }
    const two = await eventPage("id", "two");
    assert.equal(two.body.includes("data-event-register"), false, "event without a registration URL");
    assert.equal(two.body.includes("data-event-ended"), false, "an upcoming event shows no past label");
  });

  test("ET7 Coming Soon cards fill the upcoming grid up to four", async (t) => {
    if (realEvents) {
      t.skip("OBSERVED: a real event exists, the card count is not exact");
      return;
    }
    assert.equal(comingSoonCards((await indexPage("id")).body), 1, "ID: 3 upcoming events -> 1 card");
    assert.equal(comingSoonCards((await indexPage("en")).body), 2, "EN: 2 upcoming events -> 2 cards");
  });

  test("ET8 the grid is 4 columns on desktop, 2 on tablet, 1 on mobile; the event image frame is portrait 1080:1350", async () => {
    const body = (await indexPage("id")).body;
    const grids = tags(body, "ul").filter((tag) => "data-event-grid" in tag);
    assert.equal(grids.length, 2, "an upcoming and a past grid");
    for (const grid of grids) {
      const classes = (grid.class ?? "").split(/\s+/);
      for (const name of ["grid", "grid-cols-1", "sm:grid-cols-2", "lg:grid-cols-4"]) assert.equal(classes.includes(name), true, `grid class ${name}: ${grid.class}`);
    }
    assert.equal(body.includes("aspect-[1080/1350]"), true, "1080x1350 portrait aspect frame");
    assert.equal(body.includes("aspect-[1350/1080]"), false, "no landscape frame");
  });

  test("ET9 an unknown, malformed or other-locale slug answers the Mahira not-found page; the index is never a 404", async () => {
    assertNotFoundPage(await getPage(`/id/events/${PREFIX}tidak-ada`), "/id/events/<unknown>", "id");
    assertNotFoundPage(await getPage("/en/events/Not%20A%20Slug"), "/en/events/<malformed>", "en");
    for (const locale of ["id", "en"] as const) assert.equal((await indexPage(locale)).status, 200, `/${locale}/events status`);
  });

  test("ET10 the sitemap lists both indexes and the visible events only", async () => {
    const locs = await sitemapLocs();
    for (const locale of ["id", "en"] as const) assert.equal(locs.includes(`${SITE}/${locale}/events`), true, `/${locale}/events missing`);
    for (const tag of ["one", "run", "old"]) {
      assert.equal(locs.includes(`${SITE}/id/events/${byTag(tag).slug.id}`), true, `ID ${tag} missing`);
      assert.equal(locs.includes(`${SITE}/en/events/${byTag(tag).slug.en}`), true, `EN ${tag} missing`);
    }
    assert.equal(locs.includes(`${SITE}/id/events/${byTag("two").slug.id}`), true, "ID-only event in ID");
    assert.equal(locs.includes(`${SITE}/id/events/${byTag("noready").slug.id}`), true, "no-EN-box event in ID");
    assert.equal(locs.some((loc) => loc.includes(byTag("two").slug.en) || loc.includes(byTag("noready").slug.en)), false, "event hidden in EN is in the sitemap as EN");
    assert.equal(locs.some((loc) => loc.includes(byTag("draft").slug.id)), false, "draft in the sitemap");
  });

  test("ET11 anonymous REST and GraphQL are denied; the Editor reads and cannot delete through REST", async () => {
    const reads = [
      "/api/events",
      "/api/events?locale=en",
      "/api/events?draft=true",
      "/api/events?locale=all",
      "/api/events?fallback-locale=",
      "/api/events?fallback-locale=id&locale=en",
      `/api/events/${id("one")}`,
      `/api/events/${id("draft")}?draft=true`,
      "/api/events/versions",
    ];
    for (const path of reads) {
      const result = await rest("GET", path);
      assert.equal(result.status === 403 || result.status === 404, true, `anonymous GET ${path}: ${restFact(result)}`);
      assert.equal(JSON.stringify(result.body).includes(LABEL), false, `anonymous GET ${path}: content in the body`);
    }
    const create = await rest("POST", "/api/events?locale=id", {
      body: { title: fx("id", "ANON", "title"), slug: `${PREFIX}anon`, summary: "x", startsAt: "2098-01-01T00:00:00.000Z", _status: "published" },
    });
    assert.equal(create.status, 403, `anonymous POST: ${restFact(create)}`);
    const patch = await rest("PATCH", `/api/events/${id("one")}?locale=id`, { body: { title: fx("id", "ANON", "title") } });
    assert.equal(patch.status === 403 || patch.status === 404, true, `anonymous PATCH: ${restFact(patch)}`);
    const graphql = await rest("POST", "/api/graphql", { body: { query: "{ Events { docs { title } } }" } });
    assert.equal(graphql.status >= 400, true, `anonymous POST /api/graphql: ${restFact(graphql)}`);
    assert.equal(JSON.stringify(graphql.body).includes(LABEL), false, "GraphQL: content in the body");
    const unchanged = await p().findByID({ collection: "events", id: id("one"), locale: "id", depth: 0, overrideAccess: true });
    assert.equal(unchanged.title, title("id", "one"), "anonymous writes changed nothing");
    const staff = await rest("GET", `/api/events/${id("draft")}?locale=id&depth=0&draft=true`, { token: editor() });
    assert.equal(staff.status, 200, `Editor GET draft: ${restFact(staff)}`);
    assert.equal(staff.body.title, title("id", "draft"), "Editor reads the draft");
    const remove = await rest("DELETE", `/api/events/${id("draft")}`, { token: editor() });
    assert.equal(remove.status === 403 || remove.status === 404, true, `Editor DELETE (Admin only): ${restFact(remove)}`);
    assert.equal((await p().findByID({ collection: "events", id: id("draft"), locale: "id", draft: true, depth: 0, overrideAccess: true })).id, id("draft"), "the record still exists");
  });

  test("ET12 times are shown in the event's own zone with its label (WIB, WITA, WIT), in both languages", async () => {
    const idOne = (await eventPage("id", "one")).body;
    const enOne = (await eventPage("en", "one")).body;
    assert.equal(idOne.includes("10.00–13.00 WITA"), true, "ID Makassar time range with WITA");
    assert.equal(enOne.includes("10:00–13:00 WITA"), true, "EN Makassar time range with WITA");
    assert.equal(idOne.includes("Maret 2098"), true, "ID month name");
    assert.equal(enOne.includes("March 2098"), true, "EN month name");
    const index = (await indexPage("id")).body;
    assert.equal(index.includes("09.30 WIT"), true, "Jayapura time with WIT on the index");
    assert.equal(index.includes("07.00 WIB"), true, "default zone with WIB on the index");
    assert.equal(/<time[^>]*dateTime="2098-03-10T02:00:00.000Z"/.test(index) || /<time[^>]*datetime="2098-03-10T02:00:00.000Z"/i.test(index), true, "<time> carries the ISO start");
  });

  test("ET13 Acara is a header item (after Learning Hub, Owner 2026-12-17) and a footer item of /; the events index marks it as the current page", async () => {
    const home: PageResult = await getPage("/");
    assert.equal(home.status, 200, `GET / ${pageFact(home)}`);
    assert.notEqual(home.body.indexOf("<footer"), -1, "footer present");
    const items = [...home.body.matchAll(/<a\s[^>]*data-nav-item="events"[^>]*>/g)];
    // The streamed Suspense fallback and the final footer can both be in the HTML: sort the matches by the element they sit in.
    const inFooter = items.filter((item) => home.body.lastIndexOf("<footer", item.index ?? -1) > home.body.lastIndexOf("</footer>", item.index ?? -1));
    const inHeader = items.filter((item) => !inFooter.includes(item));
    assert.equal(inFooter.length >= 1, true, "an events item in the footer of /");
    assert.equal(inHeader.length, 1, "one events item in the header of /");
    for (const item of items) assert.equal(attributes(item[0]).href, "/id/events", "href");
    const page = await indexPage("id");
    const header = page.body.slice(page.body.indexOf("<header"), page.body.indexOf("</header>"));
    assert.match(header, /<a\s[^>]*data-nav-item="events"[^>]*aria-current="page"|<a\s[^>]*aria-current="page"[^>]*data-nav-item="events"/, "the header marks Acara as the current page");
  });

  test("ET14 SEO: self canonical, hreflang for both indexes; a bilingual event has hreflang, an ID-only event has none; the page shows its own language", async () => {
    for (const locale of ["id", "en"] as const) {
      const index = await indexPage(locale);
      assert.deepEqual(canonicals(index.body), [`${SITE}/${locale}/events`], `/${locale}/events canonical`);
      assert.deepEqual(hreflangs(index.body), { id: `${SITE}/id/events`, en: `${SITE}/en/events` }, `/${locale}/events hreflang`);
    }
    const one = await eventPage("id", "one");
    assert.deepEqual(canonicals(one.body), [`${SITE}/id/events/${byTag("one").slug.id}`], "ID event canonical");
    assert.deepEqual(hreflangs(one.body), { id: `${SITE}/id/events/${byTag("one").slug.id}`, en: `${SITE}/en/events/${byTag("one").slug.en}` }, "ID event hreflang");
    const two = await eventPage("id", "two");
    assert.deepEqual(hreflangs(two.body), {}, "ID-only event has no hreflang");
    const en = await eventPage("en", "one");
    assert.equal(en.body.includes(title("en", "one")), true, "EN page shows the EN title");
    assert.equal(en.body.includes(title("id", "one")), false, "EN page shows the ID title");
  });
});
