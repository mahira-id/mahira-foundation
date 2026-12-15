import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { Payload } from "payload";

import { findActiveTopics, PUBLICATION_POPULATE, PUBLICATION_SELECT } from "../../lib/cms/homepage-query";
import { homepageIds, planHomepageTabs, toHomepageContent, type HomeTabsPlan } from "../../lib/home/homepage-tabs";
import {
  HOME_TAB_LIMIT,
  formatPublicationDate,
  planHomepage,
  publicationYear,
  readErrorLabel,
  toHomePublication,
  toHomeTopics,
  type HomePublication,
  type HomePublicationDoc,
  type HomepageData,
} from "../../lib/home/homepage-view";
import type { IndexRef, IndexTermDoc } from "../../lib/publications/index-view";

/**
 * Homepage view model (M3-04, DECISIONS §2.7; Publication Type tabs and
 * covers since M8-01, §2.27). No database, no env.
 * The machine time zone is KST (UTC+9), so WIB cases differ from both UTC
 * and the local zone.
 */
function doc(overrides: Partial<HomePublicationDoc> = {}): HomePublicationDoc {
  return {
    slug: "pub",
    title: "Judul",
    summary: "Ringkasan",
    accessLevel: "public",
    publicationType: { name: "Policy Brief" },
    topics: [{ name: "Topik Utama" }, { name: "Topik Kedua" }],
    authors: [{ displayName: "Penulis Satu" }, { displayName: "Penulis Dua" }],
    publishedAt: "2026-10-27T18:30:00.000Z",
    createdAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  };
}

function pubs(count: number): HomePublication[] {
  return Array.from({ length: count }, (_, index) => toHomePublication(doc({ slug: `pub-${index + 1}` })));
}

const CREATED = "2026-01-01T00:00:00.000Z";

function ref(id: number, publicationType: number | null, publishedAt: string | null = null, createdAt = CREATED): IndexRef {
  return { id, publicationType, topics: [], publishedAt, createdAt };
}

const TAB_TYPES: IndexTermDoc[] = [
  { id: 1, slug: "riset", name: "Riset", isActive: true },
  { id: 2, slug: "brief", name: "brief kebijakan", isActive: true },
  { id: 3, slug: "off", name: "Nonaktif", isActive: false },
  { id: 4, slug: "noname", name: "", isActive: true },
  { id: 5, slug: "unused", name: "Tidak dipakai", isActive: true },
  { id: 6, slug: "unset", name: "Tanpa status", isActive: null },
];

/** A row of the page query for `id` (the docs findIndexPage returns). */
function row(id: number): HomePublicationDoc & { id: number } {
  return { ...doc({ slug: `pub-${id}` }), id };
}

type FindArgs = Record<string, unknown>;

/** A `find` that records its arguments and answers call n with `answers[n]` as docs. */
function recordingFind(answers: unknown[][]): { payload: Pick<Payload, "find">; calls: FindArgs[] } {
  const calls: FindArgs[] = [];
  const find = async (args: FindArgs) => {
    calls.push(args);
    return { docs: answers[calls.length - 1] ?? [] };
  };
  return { payload: { find } as unknown as Pick<Payload, "find">, calls };
}

/** Anonymous public read options (DEC-002, no draft, no locale fallback). */
function assertAnonymousRead(args: FindArgs, label: string, withDraft: boolean): void {
  assert.equal(args.locale, "id", `${label}: locale id`);
  assert.equal(args.fallbackLocale, false, `${label}: fallbackLocale false`);
  assert.equal(args.overrideAccess, false, `${label}: overrideAccess false`);
  assert.equal("user" in args, false, `${label}: no user`);
  if (withDraft) assert.equal(args.draft, false, `${label}: draft false`);
}

describe("lib/home/homepage-view.ts", () => {
  test("H1 dates are formatted in WIB (P9 A), not UTC and not the machine zone", () => {
    assert.equal(formatPublicationDate("2026-10-27T18:30:00Z"), "28 Okt 2026", "01:30 WIB on 28 Oct (UTC: 27 Oct)");
    assert.equal(formatPublicationDate("2026-10-27T15:30:00Z"), "27 Okt 2026", "22:30 WIB on 27 Oct (KST: 28 Oct)");
    assert.equal(formatPublicationDate("2026-10-28T03:00:00Z"), "28 Okt 2026");
  });

  test("H2 Indonesian short month and two-digit day; the year is the WIB year", () => {
    assert.equal(formatPublicationDate("2026-05-04"), "04 Mei 2026");
    assert.equal(formatPublicationDate("2026-08-02"), "02 Agu 2026");
    assert.equal(publicationYear("2089-12-31T18:00:00Z"), "2090", "01:00 WIB on 1 Jan 2090 (UTC: 2089)");
    assert.equal(publicationYear("2089-12-31T16:30:00Z"), "2089", "23:30 WIB on 31 Dec 2089 (KST: 2090)");
  });

  test("H3 toHomePublication: type name, primary topic = topics[0], authors joined, null for ids/empty names and without publishedAt", () => {
    assert.deepEqual(toHomePublication(doc()), {
      slug: "pub",
      title: "Judul",
      summary: "Ringkasan",
      typeName: "Policy Brief",
      topicName: "Topik Utama",
      authorNames: "Penulis Satu, Penulis Dua",
      accessLevel: "public",
      publishedAt: "2026-10-27T18:30:00.000Z",
      dateLabel: "28 Okt 2026",
      year: "2026",
      cover: null,
    });
    const unpopulated = toHomePublication(
      doc({ publicationType: 7, topics: [3, { name: "Kedua" }], authors: [5, { displayName: null }, { displayName: "Ada" }] }),
    );
    assert.equal(unpopulated.typeName, null, "relation id -> null");
    assert.equal(unpopulated.topicName, null, "primary topic is an id -> null (not the second topic)");
    assert.equal(unpopulated.authorNames, "Ada");
    const emptyNames = toHomePublication(doc({ publicationType: { name: "" }, topics: [{ name: null }] }));
    assert.equal(emptyNames.typeName, null, "empty type name -> null");
    assert.equal(emptyNames.topicName, null, "null topic name -> null");
    const undated = toHomePublication(doc({ publishedAt: null }));
    assert.deepEqual(
      [undated.publishedAt, undated.dateLabel, undated.year],
      [null, null, null],
      "without publishedAt no date or year, even with createdAt (P4b (i))",
    );
  });

  test("H4 toHomeTopics: only active topics with an ID name, sorted with the id collator, empty description -> null", () => {
    const topics = toHomeTopics([
      { slug: "zebra", name: "Zebra", isActive: true, description: "Z" },
      { slug: "off", name: "Aktif tidak", isActive: false },
      { slug: "unset", name: "Tanpa status", isActive: null },
      { slug: "noname", name: "", isActive: true },
      { slug: "ekonomi", name: "Ekonomi", isActive: true, description: "" },
      { slug: "air", name: "air", isActive: true, description: "Tata kelola air" },
    ]);
    assert.deepEqual(topics, [
      { slug: "air", name: "air", description: "Tata kelola air" },
      { slug: "ekonomi", name: "Ekonomi", description: null },
      { slug: "zebra", name: "Zebra", description: "Z" },
    ]);
  });

  test("H5 / HTU5 planHomepage: off, error, empty, lead + tabs (the lead stays in its tab), tabs without a lead", () => {
    const topics = [{ slug: "t", name: "T", description: null }];
    assert.deepEqual(planHomepage({ status: "off" }), { notice: "empty", lead: null, tabs: [], topics: [] });
    assert.deepEqual(planHomepage({ status: "error" }), { notice: "error", lead: null, tabs: [], topics: [] });
    assert.deepEqual(
      planHomepage({ status: "error", topics } as unknown as HomepageData).topics,
      [],
      "an error result never shows Bidang kerja, even with topics attached (P3 A)",
    );
    assert.deepEqual(planHomepage({ status: "ok", publications: [], tabs: [], topics }), {
      notice: "empty",
      lead: null,
      tabs: [],
      topics,
    });
    const [only] = pubs(1);
    assert.deepEqual(planHomepage({ status: "ok", publications: [only], tabs: [], topics }), {
      notice: null,
      lead: only,
      tabs: [],
      topics,
    }, "a lead without a typed tab (no active named type) still shows");
    const five = pubs(5);
    const tabs = [{ slug: "riset", name: "Riset", items: five }];
    assert.deepEqual(planHomepage({ status: "ok", publications: [five[0]], tabs, topics }), {
      notice: null,
      lead: five[0],
      tabs,
      topics,
    });
    assert.equal(planHomepage({ status: "ok", publications: [], tabs, topics }).notice, null, "tabs without a lead are not empty");
  });

  test("HTU1 planHomepageTabs: only active types with an ID name and a visible publication, sorted by name with the id collator", () => {
    const refs = [ref(1, 1), ref(2, 2), ref(3, 3), ref(4, 4), ref(5, 6), ref(6, null)];
    const plan = planHomepageTabs(refs, TAB_TYPES);
    assert.deepEqual(
      plan.tabs.map((tab) => [tab.slug, tab.name]),
      [["brief", "brief kebijakan"], ["riset", "Riset"]],
      "inactive, unnamed, unset and unused types give no tab; id collator puts 'brief' before 'Riset'",
    );
    assert.deepEqual(planHomepageTabs([], TAB_TYPES), { leadId: null, tabs: [] }, "no publication: no lead, no tab");
    const duplicate = planHomepageTabs([ref(1, 1), ref(2, 7)], [...TAB_TYPES, { id: 7, slug: "riset", name: "Riset lain", isActive: true }]);
    assert.deepEqual(duplicate.tabs.map((tab) => tab.ids), [[1]], "a second type with the same slug gives no second tab");
  });

  test("HTU2 planHomepageTabs: at most HOME_TAB_LIMIT rows per tab in index order; a publication only in its own type's tab", () => {
    assert.equal(HOME_TAB_LIMIT, 5);
    const refs = [
      ref(1, 1, null, "2026-03-01T00:00:00.000Z"),
      ref(2, 1, "2090-01-01T00:00:00.000Z"),
      ref(3, 1, "2090-03-01T00:00:00.000Z"),
      ref(4, 1, null, "2026-05-01T00:00:00.000Z"),
      ref(5, 1, "2090-02-01T00:00:00.000Z"),
      ref(6, 1, "2090-02-01T00:00:00.000Z"),
      ref(7, 1, null, "2026-01-01T00:00:00.000Z"),
      ref(8, 2, "2091-01-01T00:00:00.000Z"),
    ];
    const plan = planHomepageTabs(refs, TAB_TYPES);
    const riset = plan.tabs.find((tab) => tab.slug === "riset");
    const brief = plan.tabs.find((tab) => tab.slug === "brief");
    assert.deepEqual(riset?.ids, [3, 6, 5, 2, 4], "dated newest first (ties by higher id), then undated by createdAt; the sixth and seventh are cut");
    assert.deepEqual(brief?.ids, [8]);
    const all = plan.tabs.flatMap((tab) => tab.ids);
    assert.equal(new Set(all).size, all.length, "no publication in two tabs");
  });

  test("HTU3 lead: the newest publication overall, also listed in its tab; homepageIds lead first, each id once; rows in tab order", () => {
    const refs = [ref(1, 1, "2090-01-01T00:00:00.000Z"), ref(2, 2, "2091-01-01T00:00:00.000Z"), ref(3, 1, "2089-01-01T00:00:00.000Z")];
    const plan = planHomepageTabs(refs, TAB_TYPES);
    assert.equal(plan.leadId, 2);
    assert.deepEqual(plan.tabs.find((tab) => tab.slug === "brief")?.ids, [2], "the lead stays in its tab");
    assert.deepEqual(homepageIds(plan), [2, 1, 3]);
    const untypedLead = planHomepageTabs([ref(9, null, "2099-01-01T00:00:00.000Z"), ...refs], TAB_TYPES);
    assert.equal(untypedLead.leadId, 9, "a publication without a type can still be the lead");
    assert.deepEqual(homepageIds(untypedLead), [9, 2, 1, 3]);

    const content = toHomepageContent(plan, [row(3), row(1), row(2)]);
    assert.deepEqual(content.publications.map((item) => item.slug), ["pub-2"]);
    assert.deepEqual(
      content.tabs.map((tab) => [tab.slug, tab.name, tab.items.map((item) => item.slug)]),
      [["brief", "brief kebijakan", ["pub-2"]], ["riset", "Riset", ["pub-1", "pub-3"]]],
    );
  });

  test("HTU4 an inactive type gives no tab and its publications appear in no tab; a vanished row is skipped and an empty tab dropped", () => {
    const refs = [ref(1, 3, "2091-01-01T00:00:00.000Z"), ref(2, 1, "2090-01-01T00:00:00.000Z")];
    const plan = planHomepageTabs(refs, TAB_TYPES);
    assert.deepEqual(plan.tabs.map((tab) => tab.slug), ["riset"]);
    assert.equal(plan.leadId, 1, "the lead is still the newest, whatever its type");
    assert.equal(plan.tabs.some((tab) => tab.ids.includes(1)), false);

    const vanished: HomeTabsPlan = { leadId: 1, tabs: [{ slug: "riset", name: "Riset", ids: [2] }, { slug: "brief", name: "B", ids: [3, 4] }] };
    const content = toHomepageContent(vanished, [row(2), row(4)]);
    assert.deepEqual(content.publications, [], "lead unpublished between the reads: no lead");
    assert.deepEqual(content.tabs.map((tab) => tab.items.map((item) => item.slug)), [["pub-2"], ["pub-4"]]);
    assert.deepEqual(toHomepageContent(vanished, [row(1)]).tabs, [], "tabs without rows are dropped");
  });

  test("GRU5 covers: a populated image Media with url and size is the cover; a PDF, an id or missing size gives the placeholder; the row query selects the cover", () => {
    const image = { url: "https://example.invalid/media/c.png", alt: "Sampul", mimeType: "image/png", width: 600, height: 800 };
    assert.deepEqual(toHomePublication(doc({ coverImage: image })).cover, { url: image.url, alt: "Sampul", width: 600, height: 800 });
    assert.equal(toHomePublication(doc({ coverImage: { ...image, alt: null } })).cover?.alt, "");
    for (const coverImage of [
      7,
      null,
      undefined,
      { ...image, mimeType: "application/pdf" },
      { ...image, url: null },
      { ...image, width: null },
      { ...image, height: 0 },
    ]) {
      assert.equal(toHomePublication(doc({ coverImage })).cover, null, `cover for ${JSON.stringify(coverImage)}`);
    }
    assert.equal(PUBLICATION_SELECT.coverImage, true);
    assert.deepEqual(Object.keys(PUBLICATION_POPULATE.media).sort(), [
      "_objectKey",
      "alt",
      "filename",
      "height",
      "mimeType",
      "prefix",
      "url",
      "width",
    ], "the storage adapter needs filename, prefix and _objectKey to build the url");
  });

  test("H7 findActiveTopics: isActive equals true, locale id, no fallback, anonymous", async () => {
    const { payload, calls } = recordingFind([[{ slug: "t" }]]);
    await findActiveTopics(payload);
    assert.equal(calls.length, 1);
    const [args] = calls;
    assert.equal(args.collection, "topics");
    assert.deepEqual(args.where, { isActive: { equals: true } });
    assertAnonymousRead(args, "topics", false);
  });

  test("H8 readErrorLabel gives the error name only, never the message (P3 A)", () => {
    const label = readErrorLabel(new Error("connect ECONNREFUSED postgres://u:p@host"));
    assert.equal(label, "Error");
    for (const fragment of ["postgres", "host", "p@"]) {
      assert.equal(label.includes(fragment), false, `label must not contain "${fragment}"`);
    }
    assert.equal(readErrorLabel(new TypeError("x")), "TypeError");
    assert.equal(readErrorLabel("postgres://u:p@host"), "UnknownError");
  });
});
