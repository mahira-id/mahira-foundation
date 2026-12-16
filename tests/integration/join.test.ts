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
import { assertServerUp, getPage, login, pageFact, rest, restFact } from "../helpers/http";
import { closeTestPayload, getTestPayload } from "../helpers/payload";
import { assertNotFoundPage, decodeAmp, robotsContent } from "../helpers/publication-pages";
import { FIELD_KEYS } from "../../lib/join/application-input";

/**
 * Join opportunities and the form switch (M8-03, DECISIONS §2.27), area
 * `join`, against the local test database and `next start` with the full
 * env (bun run test:integration): the anonymous reads the Join pages and
 * the form endpoint use (lib/cms/join-query.ts: published only, this
 * locale only, no fallback; the view model's EN box), the anonymous read
 * of the `join-settings` switch, and closed REST/GraphQL; and (c-ui) the
 * pages: the index (empty text, 4/2/1 grid, per-locale visibility), the
 * apply page states (switch off, form, confirmation, error summary,
 * not-found, noindex), the sitemap and the footer link.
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
type Attributes = Record<string, string>;
function attributes(tag: string): Attributes {
  const out: Attributes = {};
  for (const match of tag.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) out[(match[1] as string).toLowerCase()] = decodeAmp(match[2] as string);
  return out;
}
const slug = (name: string, locale: Locale) => `${PREFIX}${name}${locale === "en" ? "-en" : ""}`;

describe("Join opportunities and the form switch (M8-03: anonymous reads, closed REST)", () => {
  let payload: Payload | undefined;
  let originalOpen: boolean | undefined;
  let editorToken: string | undefined;
  const records = new Map<string, Opportunity>();
  /** True when a real opportunity is already visible (the empty state cannot be checked then). */
  let realOpportunities = false;
  async function anonymousIds(locale: Locale): Promise<number[]> {
    const result = await p().find({ collection: "opportunities", locale, fallbackLocale: false, draft: false, depth: 0, pagination: false, overrideAccess: false });
    return result.docs.map((doc) => doc.id);
  }
  const indexPage = (locale: Locale) => getPage(`/${locale}/join`);
  const applyPage = (locale: Locale, name: string, query = "") => getPage(`/${locale}/join/${slug(name, locale)}/apply${query}`);
  const EMPTY_TEXT: Record<Locale, string> = { id: "Belum ada posisi yang dibuka.", en: "No open positions yet." };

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
    // No opportunity yet: the first test checks the empty state, JN0 then creates the fixtures.
    await setApplicationsOpen(payload, false);
    realOpportunities = (await anonymousIds("id")).length > 0 || (await anonymousIds("en")).length > 0;
    hookNote(t, `real visible opportunities at start: ${realOpportunities}`);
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

  test("JN1 no visible opportunity: both indexes answer 200 with only the empty text, no grid and no card; indexable", async (t) => {
    if (realOpportunities) {
      t.skip("OBSERVED: a real opportunity exists, the empty state cannot be checked");
      return;
    }
    for (const locale of ["id", "en"] as const) {
      const result = await indexPage(locale);
      assert.equal(result.status, 200, `/${locale}/join ${pageFact(result)}`);
      assert.equal(result.body.includes(EMPTY_TEXT[locale]), true, `/${locale}/join: the empty text`);
      assert.equal(result.body.includes("data-join-empty"), true, `/${locale}/join: data-join-empty`);
      assert.equal(/data-join-grid(?![-\w])/.test(result.body), false, `/${locale}/join: a grid`);
      assert.equal(result.body.includes("data-join-card"), false, `/${locale}/join: a card`);
      assert.equal(result.body.includes("data-join-error-state"), false, `/${locale}/join: error state`);
      assert.equal(robotsContent(result.body)?.includes("noindex") ?? false, false, `/${locale}/join: robots ${robotsContent(result.body)}`);
    }
  });

  test("JN0 setup: the fixture opportunities are created (published both, ID-only without the EN box, a draft)", async () => {
    await createOpportunity("both", "published", true);
    await createOpportunity("idonly", "published", false);
    await createOpportunity("draft", "draft", true);
    assert.equal(records.size, 3);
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

  test("JN2 the index lists the published opportunities as cards in a 4/2/1 grid with an Apply link to each apply page; no draft, no skeleton words", async () => {
    const result = await indexPage("id");
    assert.equal(result.status, 200, `/id/join ${pageFact(result)}`);
    const grids = [...result.body.matchAll(/<ul\s[^>]*data-join-grid(?![-\w])[^>]*>/g)].map((match) => attributes(match[0]));
    assert.equal(grids.length, 1, "one grid");
    const classes = (grids[0]?.class ?? "").split(/\s+/);
    for (const name of ["grid", "grid-cols-1", "sm:grid-cols-2", "lg:grid-cols-4"]) assert.equal(classes.includes(name), true, `grid class ${name}: ${grids[0]?.class}`);
    const links = [...result.body.matchAll(/<a\s[^>]*data-join-apply[^>]*>/g)].map((match) => attributes(match[0]).href);
    for (const name of ["both", "idonly"]) {
      assert.equal(links.includes(`/id/join/${slug(name, "id")}/apply`), true, `Apply link of ${name}: ${links.join(" ")}`);
      assert.equal(result.body.includes(`${LABEL}id ${name}`), true, `card title of ${name}`);
    }
    assert.equal(result.body.includes(`${LABEL}id draft`), false, "the draft is listed");
    assert.equal(result.body.includes("data-join-empty"), false, "the empty text beside cards");
    assert.equal(result.body.includes("Coming Soon"), false, "Coming Soon words on the Join page");
  });

  test("JN3 the EN index lists only the opportunity with the EN box and shows no ID text (no silent fallback)", async () => {
    const result = await indexPage("en");
    assert.equal(result.status, 200, `/en/join ${pageFact(result)}`);
    const links = [...result.body.matchAll(/<a\s[^>]*data-join-apply[^>]*>/g)].map((match) => attributes(match[0]).href);
    assert.equal(links.includes(`/en/join/${slug("both", "en")}/apply`), true, `EN link of both: ${links.join(" ")}`);
    assert.equal(links.some((href) => href?.includes("idonly")), false, "ID-only opportunity in EN");
    assert.equal(links.some((href) => href?.includes("draft")), false, "draft in EN");
    assert.equal(result.body.includes(`${LABEL}id both`), false, "ID title in EN");
    assert.equal(result.body.includes(`${LABEL}en both`), true, "EN title");
  });

  test("JN4 the switch is off: the apply page shows the closed notice and no form (ID and EN)", async () => {
    await setApplicationsOpen(p(), false);
    for (const locale of ["id", "en"] as const) {
      const result = await applyPage(locale, "both");
      assert.equal(result.status, 200, `apply ${locale} ${pageFact(result)}`);
      assert.equal(/<[^>]*data-join-closed[^>]*>/.test(result.body), true, `${locale}: data-join-closed`);
      assert.equal(result.body.includes(locale === "id" ? "Pendaftaran belum dibuka." : "Applications are not open yet."), true, `${locale}: closed text`);
      assert.equal(/data-join-form(?![-\w])/.test(result.body), false, `${locale}: a form while the switch is off`);
      assert.equal(result.body.includes('name="cv"'), false, `${locale}: the CV input while the switch is off`);
      assert.equal(result.body.includes(`${LABEL}${locale} both`), true, `${locale}: the position title`);
    }
  });

  test("JN5 the switch is on: the form has every field with a label, multipart POST to the endpoint, hidden locale and position, and an aria-hidden honeypot", async () => {
    await setApplicationsOpen(p(), true);
    for (const locale of ["id", "en"] as const) {
      const result = await applyPage(locale, "both");
      assert.equal(result.status, 200, `apply ${locale} ${pageFact(result)}`);
      const form = [...result.body.matchAll(/<form\s[^>]*data-join-form[^>]*>/g)].map((match) => attributes(match[0]));
      assert.equal(form.length, 1, `${locale}: one form`);
      assert.equal(form[0]?.action, "/api/join/applications", `${locale}: action`);
      assert.equal(form[0]?.method?.toLowerCase(), "post", `${locale}: method`);
      assert.equal(form[0]?.enctype, "multipart/form-data", `${locale}: enctype`);
      assert.equal(new RegExp(`<input[^>]*name="locale"[^>]*value="${locale}"`).test(result.body) || new RegExp(`<input[^>]*value="${locale}"[^>]*name="locale"`).test(result.body), true, `${locale}: hidden locale`);
      assert.equal(new RegExp(`name="opportunity"[^>]*value="${record("both").id}"`).test(result.body) || new RegExp(`value="${record("both").id}"[^>]*name="opportunity"`).test(result.body), true, `${locale}: hidden position`);
      for (const key of FIELD_KEYS) {
        assert.equal(result.body.includes(`id="field-${key}"`), true, `${locale}: field-${key}`);
        if (key !== "currentStatus") assert.equal(result.body.includes(`for="field-${key}"`), true, `${locale}: a label for field-${key}`);
      }
      assert.equal(/<fieldset[^>]*id="field-currentStatus"/.test(result.body), true, `${locale}: the status fieldset`);
      assert.equal([...result.body.matchAll(/type="radio"/g)].length, 4, `${locale}: four status radios`);
      assert.equal(/<input[^>]*type="file"[^>]*accept="application\/pdf,\.pdf"|<input[^>]*accept="application\/pdf,\.pdf"[^>]*type="file"/.test(result.body), true, `${locale}: the PDF file input`);
      assert.equal(/<a\s[^>]*data-join-privacy[^>]*>/.test(result.body), true, `${locale}: privacy link`);
      assert.equal(attributes((/<a\s[^>]*data-join-privacy[^>]*>/.exec(result.body) ?? [""])[0]).href, `/${locale}/privacy`, `${locale}: privacy href`);
      const honeypot = /<div\s[^>]*data-join-honeypot[^>]*>/.exec(result.body);
      assert.ok(honeypot, `${locale}: honeypot wrapper`);
      assert.equal(attributes(honeypot[0])["aria-hidden"], "true", `${locale}: honeypot aria-hidden`);
      const trap = /<input\s[^>]*name="website"[^>]*>/.exec(result.body);
      assert.ok(trap, `${locale}: honeypot input`);
      assert.equal(attributes(trap[0]).tabindex, "-1", `${locale}: honeypot tabindex`);
      assert.equal(attributes(trap[0]).autocomplete, "off", `${locale}: honeypot autocomplete`);
      assert.equal(result.body.includes("data-join-closed"), false, `${locale}: closed notice beside the form`);
      assert.equal(result.body.includes("data-join-invalid"), false, `${locale}: error summary without an error`);
    }
  });

  test("JN6 ?status=sent shows the on-screen confirmation and no form, with the switch on and off", async () => {
    for (const open of [true, false]) {
      await setApplicationsOpen(p(), open);
      const result = await applyPage("id", "both", "?status=sent");
      assert.equal(result.status, 200, `apply sent ${pageFact(result)}`);
      const box = /<div\s[^>]*data-join-confirmation[^>]*>/.exec(result.body);
      assert.ok(box, `switch ${open}: confirmation`);
      assert.equal(attributes(box[0]).role, "status", "role=status");
      assert.equal(result.body.includes("Lamaran Anda sudah kami terima."), true, "confirmation text");
      assert.equal(/data-join-form(?![-\w])/.test(result.body), false, `switch ${open}: a form beside the confirmation`);
    }
    const english = await applyPage("en", "both", "?status=sent");
    assert.equal(english.body.includes("We have received your application."), true, "EN confirmation");
  });

  test("JN7 ?status=invalid lists only the known failing fields (never echoes the query), marks them aria-invalid and keeps the form", async () => {
    await setApplicationsOpen(p(), true);
    const result = await applyPage("id", "both", "?status=invalid&fields=email,unknown,cv,%3Cscript%3E");
    assert.equal(result.status, 200, `apply invalid ${pageFact(result)}`);
    const summary = /<div\s[^>]*data-join-invalid[^>]*>/.exec(result.body);
    assert.ok(summary, "error summary");
    assert.equal(attributes(summary[0]).role, "alert", "role=alert");
    const links = [...result.body.matchAll(/<a\s[^>]*href="(#field-[^"]*)"[^>]*>/g)].map((match) => match[1]);
    assert.deepEqual(links, ["#field-email", "#field-cv"], "summary links: known keys in form order");
    const summaryHtml = result.body.slice(summary.index ?? 0, result.body.indexOf("</div>", summary.index ?? 0));
    assert.equal(summaryHtml.includes("unknown"), false, "an unknown key is echoed in the error summary");
    assert.equal(/<[^>]*\bid="field-unknown"/.test(result.body), false, "an unknown key became a field");
    assert.equal(result.body.includes("&lt;script"), false, "markup from the query");
    const email = /<input\s[^>]*id="field-email"[^>]*>/.exec(result.body);
    assert.equal(attributes((email ?? [""])[0])["aria-invalid"], "true", "email aria-invalid");
    const city = /<input\s[^>]*id="field-city"[^>]*>/.exec(result.body);
    assert.equal("aria-invalid" in attributes((city ?? [""])[0]), false, "city is not marked invalid");
    assert.equal(/data-join-form(?![-\w])/.test(result.body), true, "the form stays");
    const errored = await applyPage("id", "both", "?status=error");
    assert.equal(/<p\s[^>]*data-join-error[^>]*>/.test(errored.body), true, "save-failed alert");
    assert.equal(/data-join-form(?![-\w])/.test(errored.body), true, "the form stays after a save error");
  });

  test("JN8 an unknown, draft, other-locale or EN-without-box slug answers the Mahira not-found page", async () => {
    assertNotFoundPage(await getPage(`/id/join/${PREFIX}tidak-ada/apply`), "/id/join/<unknown>/apply", "id");
    assertNotFoundPage(await getPage(`/id/join/${slug("draft", "id")}/apply`), "draft", "id");
    assertNotFoundPage(await getPage(`/en/join/${slug("both", "id")}/apply`), "ID slug in EN", "en");
    assertNotFoundPage(await getPage(`/en/join/${slug("idonly", "en")}/apply`), "no EN box", "en");
    assertNotFoundPage(await getPage("/id/join/Not%20A%20Slug/apply"), "malformed slug", "id");
  });

  test("JN9 the apply page is noindex and not in the sitemap; the index is indexable, has canonical and hreflang, and is in the sitemap", async () => {
    const apply = await applyPage("id", "both");
    assert.equal(robotsContent(apply.body)?.includes("noindex") ?? false, true, `apply robots ${robotsContent(apply.body)}`);
    const map = await getPage("/sitemap.xml");
    assert.equal(map.status, 200, `GET /sitemap.xml ${pageFact(map)}`);
    const locs = [...map.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1] as string);
    assert.equal(locs.some((loc) => loc.includes("/apply")), false, "an apply page in the sitemap");
    assert.equal(locs.some((loc) => loc.includes(`${PREFIX}`) && loc.includes("/join/")), false, "a fixture position in the sitemap");
    for (const locale of ["id", "en"] as const) assert.equal(locs.includes(`https://mahira.id/${locale}/join`), true, `/${locale}/join missing`);
    const index = await indexPage("id");
    const links = [...index.body.matchAll(/<link\s[^>]*>/g)].map((match) => attributes(match[0]));
    assert.equal(links.some((tag) => tag.rel === "canonical" && tag.href?.endsWith("/id/join")), true, "canonical");
    assert.equal(links.some((tag) => tag.rel === "alternate" && tag.hreflang === "en" && tag.href?.endsWith("/en/join")), true, "hreflang en");
    assert.equal(robotsContent(index.body)?.includes("noindex") ?? false, false, "index robots");
  });

  test("JN10 the footer of / links Bergabung and the header does not", async () => {
    const home = await getPage("/");
    assert.equal(home.status, 200, `GET / ${pageFact(home)}`);
    const items = [...home.body.matchAll(/<a\s[^>]*data-nav-item="join"[^>]*>/g)];
    assert.equal(items.length >= 1, true, "a join nav item on /");
    for (const item of items) {
      const at = item.index ?? -1;
      assert.equal(home.body.lastIndexOf("<footer", at) > home.body.lastIndexOf("</footer>", at), true, "the join item is in the footer, not the header");
      assert.equal(attributes(item[0]).href, "/id/join", "footer href");
    }
    const page = await indexPage("id");
    const header = page.body.slice(page.body.indexOf("<header"), page.body.indexOf("</header>"));
    assert.equal(header.includes("/id/join"), false, "the header links to the join page");
  });
});
