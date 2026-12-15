import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { Payload } from "payload";

import { findApplicationsOpen, findPublicOpportunities, findPublicOpportunity, findPublicOpportunityById } from "../../lib/cms/join-query";
import { isOpportunityVisible, opportunityCards, type OpportunityDoc } from "../../lib/join/opportunity-view";
import type { Opportunity } from "../../payload/payload-types";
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
import { assertServerUp, login, rest, restFact } from "../helpers/http";
import { closeTestPayload, getTestPayload } from "../helpers/payload";

/**
 * Join opportunities and the form switch (M8-03, DECISIONS §2.27), area
 * `join`, against the local test database and `next start` with the full
 * env (bun run test:integration): the anonymous reads the Join pages and
 * the form endpoint use (lib/cms/join-query.ts: published only, this
 * locale only, no fallback; the view model's EN box), the anonymous read
 * of the `join-settings` switch, and closed REST/GraphQL. The page tests
 * (index, apply page, form states) are added with the pages (c-ui).
 *
 * Fixtures: Editor fixture-test-join-editor@example.invalid (REST token,
 * never printed); opportunities `both` (published, ID + EN, EN ready, with
 * a section), `idonly` (published, EN texts without the EN box) and `draft`
 * (never published). The switch is set back to its value at the start. The
 * Owner guard runs before any write and after cleanup.
 */
type Locale = "id" | "en";
const AREA = "join";
const PREFIX = areaPrefix(AREA);
const LABEL = areaLabel(AREA);
const EDITOR_EMAIL = areaEmail(AREA, "editor");
const slug = (name: string, locale: Locale) => `${PREFIX}${name}${locale === "en" ? "-en" : ""}`;

describe("Join opportunities and the form switch (M8-03: anonymous reads, closed REST)", () => {
  let payload: Payload | undefined;
  let originalOpen: boolean | undefined;
  let editorToken: string | undefined;
  const records = new Map<string, Opportunity>();

  function p(): Payload {
    if (!payload) throw new Error("Payload not initialised (before hook failed)");
    return payload;
  }
  function editor(): string {
    if (!editorToken) throw new Error("editor login failed (before hook)");
    return editorToken;
  }
  function record(name: string): Opportunity {
    const value = records.get(name);
    if (!value) throw new Error(`opportunity ${name} not created (before hook failed)`);
    return value;
  }

  async function createOpportunity(name: string, status: "published" | "draft", enReady: boolean): Promise<void> {
    const created = await p().create({
      collection: "opportunities",
      locale: "id",
      data: {
        title: `${LABEL}id ${name}`,
        slug: slug(name, "id"),
        summary: `${LABEL}id ringkasan ${name}`,
        location: `${LABEL}Jakarta`,
        sections: [{ heading: `${LABEL}Tugas`, body: `${LABEL}isi tugas ${name}` }],
        enReady,
        _status: status,
      },
      draft: status === "draft",
      depth: 0,
      overrideAccess: true,
    });
    await p().update({
      collection: "opportunities",
      id: created.id,
      locale: "en",
      data: { title: `${LABEL}en ${name}`, slug: slug(name, "en"), summary: `${LABEL}en summary ${name}`, _status: status },
      draft: status === "draft",
      depth: 0,
      overrideAccess: true,
    });
    records.set(name, created);
  }

  before(async (t) => {
    payload = await getTestPayload();
    hookNote(t, `cleanup at start removed ${formatCounts(await cleanupArea(payload, AREA))}`);
    await assertOwnerIntact(payload);
    await assertServerUp();
    originalOpen = await readApplicationsOpen(payload);
    const secret = randomPassword();
    await p().create({ collection: "users", data: { email: EDITOR_EMAIL, password: secret, role: "editor" }, overrideAccess: true });
    editorToken = await login(EDITOR_EMAIL, secret);
    await createOpportunity("both", "published", true);
    await createOpportunity("idonly", "published", false);
    await createOpportunity("draft", "draft", true);
  });

  after(async (t) => {
    try {
      if (payload) {
        hookNote(t, `cleanup at end removed ${formatCounts(await cleanupArea(payload, AREA))}`);
        if (originalOpen !== undefined) await setApplicationsOpen(payload, originalOpen);
        await assertOwnerIntact(payload);
        const left = await countLeftovers(payload, AREA);
        if (totalOf(left) !== 0) throw new Error(`fixtures left after cleanup: ${formatCounts(left)}`);
      }
    } finally {
      await closeTestPayload(payload);
    }
  });

  test("JN13 anonymous reads: published only, this locale's text only (no fallback); the view model hides EN without the EN box; the apply read has the sections", async () => {
    const fixtureIds = new Set([...records.values()].map((value) => value.id));
    const ours = (docs: { id: number }[]) => docs.filter((doc) => fixtureIds.has(doc.id));
    const idDocs = ours(await findPublicOpportunities(p(), "id")) as OpportunityDoc[];
    assert.deepEqual(idDocs.map((doc) => doc.id).sort(), [record("both").id, record("idonly").id].sort(), "ID: the two published ones, not the draft");
    assert.equal(idDocs.every((doc) => doc._status === "published"), true);
    const enDocs = ours(await findPublicOpportunities(p(), "en")) as OpportunityDoc[];
    assert.deepEqual(enDocs.map((doc) => doc.id).sort(), [record("both").id, record("idonly").id].sort(), "EN read: published records");
    assert.deepEqual(opportunityCards(enDocs, "en").map((card) => card.id), [record("both").id], "EN cards: only with the EN box");
    assert.deepEqual(
      opportunityCards(idDocs, "id").map((card) => card.applyHref).sort(),
      [`/id/join/${slug("both", "id")}/apply`, `/id/join/${slug("idonly", "id")}/apply`].sort(),
    );
    const enBoth = enDocs.find((doc) => doc.id === record("both").id);
    assert.equal(enBoth?.title, `${LABEL}en both`, "EN text");
    assert.equal(enBoth?.location ?? null, null, "no fallback: the ID location is not shown in EN");
    assert.equal("sections" in (enBoth ?? {}), false, "the index read has no sections");

    const page = (await findPublicOpportunity(p(), "id", slug("both", "id"))) as OpportunityDoc | null;
    assert.equal(page?.id, record("both").id);
    assert.equal(Array.isArray(page?.sections) && page.sections.length === 1, true, "apply read: sections");
    assert.equal(await findPublicOpportunity(p(), "id", slug("draft", "id")), null, "draft slug: nothing");
    assert.equal(await findPublicOpportunity(p(), "en", slug("both", "id")), null, "ID slug in EN: nothing");
    const draftById = await findPublicOpportunityById(p(), record("draft").id, "id");
    assert.equal(draftById, null, "draft by id: nothing (the form endpoint takes no application)");
    const idOnlyEn = (await findPublicOpportunityById(p(), record("idonly").id, "en")) as OpportunityDoc | null;
    assert.equal(isOpportunityVisible(idOnlyEn, "en"), false, "EN box unchecked: not visible in EN");
    assert.equal(isOpportunityVisible((await findPublicOpportunityById(p(), record("idonly").id, "id")) as OpportunityDoc, "id"), true);
    const asked = await p().find({
      collection: "opportunities",
      where: { id: { equals: record("both").id } },
      locale: "en",
      fallbackLocale: "id",
      depth: 0,
      overrideAccess: false,
    });
    assert.equal(asked.docs[0]?.location ?? null, null, "an anonymous read that asks for the ID fallback still gets no ID text (denyPublicFallback)");
  });

  test("JN12 the switch: read anonymously, true only while an Admin has checked it", async () => {
    await setApplicationsOpen(p(), true);
    assert.equal(await findApplicationsOpen(p()), true, "checked");
    await setApplicationsOpen(p(), false);
    assert.equal(await findApplicationsOpen(p()), false, "unchecked");
  });

  test("JN11 REST and GraphQL: anonymous cannot read opportunities or the switch; the Editor reads opportunities but cannot change the switch", async () => {
    await setApplicationsOpen(p(), false);
    for (const path of ["/api/opportunities", `/api/opportunities/${record("both").id}`, "/api/opportunities?locale=en", "/api/globals/join-settings"]) {
      const result = await rest("GET", path);
      assert.equal(result.status, 403, `anonymous GET ${path}: ${restFact(result)}`);
      assert.equal(JSON.stringify(result.body).includes(LABEL), false, `anonymous GET ${path}: fixture text`);
    }
    const anonymousSwitch = await rest("POST", "/api/globals/join-settings", { body: { applicationsOpen: true } });
    assert.equal(anonymousSwitch.status >= 400, true, `anonymous POST join-settings: ${restFact(anonymousSwitch)}`);
    const graphql = await rest("POST", "/api/graphql", { body: { query: "{ Opportunities { docs { title } } }" } });
    assert.equal(graphql.status >= 400, true, `GraphQL: ${restFact(graphql)}`);
    const list = await rest("GET", `/api/opportunities/${record("draft").id}?draft=true&depth=0`, { token: editor() });
    assert.equal(list.status, 200, `Editor GET a draft opportunity: ${restFact(list)}`);
    const editorSwitch = await rest("POST", "/api/globals/join-settings", { token: editor(), body: { applicationsOpen: true } });
    assert.equal(editorSwitch.status, 403, `Editor POST join-settings: ${restFact(editorSwitch)}`);
    assert.equal(await readApplicationsOpen(p()), false, "the switch is unchanged");
    const editorDelete = await rest("DELETE", `/api/opportunities/${record("both").id}`, { token: editor() });
    assert.equal(editorDelete.status >= 400, true, `Editor DELETE: ${restFact(editorDelete)}`);
  });
});
