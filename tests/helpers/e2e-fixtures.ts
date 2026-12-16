import type { Payload, RequiredDataFromCollectionSlug } from "payload";

import type { LearningResource } from "../../payload/payload-types";
import {
  areaEmail,
  areaLabel,
  areaPrefix,
  assertOwnerIntact,
  cleanupArea,
  countLeftovers,
  createGroup,
  firstId,
  formatCounts,
  randomPassword,
  setApplicationsOpen,
  totalOf,
} from "./fixtures";
import { fixturePdf } from "./pdf";
import { assertSafeAuthTarget, countAuthUsers, createAuthUser, sweepAuthUsers } from "./supabase-admin";

/**
 * Fixtures of the E2E suite (`bun run test:e2e`, M4-01, DECISIONS §2.22
 * decision 13), area `e2e`, written to the local test database and to the
 * APP project's Auth through the same guards as the integration tests: slugs,
 * file names and email local parts start with `fixture-test-e2e-`, the
 * Owner's account is never touched, and `cleanupE2eFixtures` removes
 * everything (also at the start of the next run).
 *
 * The facts the specs need go to a JSON file (names, slugs, labels, no
 * secret); the two passwords reach the specs only through the environment of
 * the Playwright child process (E2E_EDITOR_PASSWORD, E2E_USER_PASSWORD).
 * The Learning Hub and About globals are never written.
 */
const AREA = "e2e" as const;
const AUTH_AREA = "e2e" as const;
const PREFIX = areaPrefix(AREA);
const LABEL = areaLabel(AREA);
const SYNTHETIC_VIDEO_ID = "fixtureVid1";

type PubData = RequiredDataFromCollectionSlug<"publications">;
type Level = "public" | "registered";
type Locale = "id" | "en";

export type E2ePublication = {
  slug: string;
  title: string;
  /** A word only this fixture uses, for the search specs. */
  searchWord: string;
  publicFileLabel: string;
  registeredFileLabel: string;
};

export type E2eFacts = {
  editorEmail: string;
  userEmail: string;
  /** Public ID publication with one public and one `registered` file. */
  pub: E2ePublication;
  /** Public EN publication with one public and one `registered` file. */
  enPub: E2ePublication;
  hub: {
    topicName: Record<Locale, string>;
    video: { title: Record<Locale, string> };
    guide: { slug: Record<Locale, string>; title: Record<Locale, string>; heading: Record<Locale, string> };
    /** A published toolkit with one ready PDF (page with the file panel, and the catalog's Toolkit section). */
    toolkit: { slug: Record<Locale, string>; title: Record<Locale, string> };
  };
  /** An upcoming event with a registration link, and a past one (M8-02). */
  events: { upcoming: E2eEvent; past: E2eEvent };
  /** A published position in ID and EN, and the test email of the E2E applicant (M8-03). */
  join: { slug: Record<Locale, string>; title: Record<Locale, string>; applicantEmail: string };
};

/** Facts of the two fixture events (M8-02): both in ID and EN. */
export type E2eEvent = { slug: Record<Locale, string>; title: Record<Locale, string>; registerUrl: string };
export type E2eSecrets = { editorPassword: string; userPassword: string };

export function e2eEnvNames(): { editor: string; user: string; facts: string } {
  return { editor: "E2E_EDITOR_PASSWORD", user: "E2E_USER_PASSWORD", facts: "E2E_FACTS" };
}

export async function cleanupE2eFixtures(payload: Payload): Promise<string> {
  const removed = formatCounts(await cleanupArea(payload, AREA));
  const users = await sweepAuthUsers(AUTH_AREA);
  return `${removed} publicUsers=${users}`;
}

/** Throws when anything of the area is left (database or Auth). */
export async function assertNoE2eLeftovers(payload: Payload): Promise<void> {
  const left = await countLeftovers(payload, AREA);
  if (totalOf(left) !== 0) throw new Error(`E2E fixtures left after cleanup: ${formatCounts(left)}`);
  const users = await countAuthUsers(AUTH_AREA);
  if (users !== 0) throw new Error(`E2E public fixture users left after the sweep: ${users}`);
}

export async function createE2eFixtures(payload: Payload): Promise<{ facts: E2eFacts; secrets: E2eSecrets }> {
  assertSafeAuthTarget();
  await assertOwnerIntact(payload);

  const slug = (name: string) => `${PREFIX}${name}`;
  const files = new Map<string, number>();

  async function upload(name: string, accessLevel: Level, language: Locale): Promise<string> {
    const data = fixturePdf(`e2e ${name}`);
    const label = `${LABEL}${name}`;
    const created = await payload.create({
      collection: "publication-files",
      data: { label, kind: "full_document", language, accessLevel, status: "ready" },
      file: { data, mimetype: "application/pdf", name: `${PREFIX}${name}.pdf`, size: data.length },
      overrideAccess: true,
      depth: 0,
    });
    files.set(name, created.id);
    return label;
  }

  async function publish(name: string, title: string, searchWord: string, locale: Locale, fileNames: string[], typeId?: number, publishedAt?: string): Promise<void> {
    const data: PubData = {
      title,
      slug: slug(name),
      locale,
      translationGroup: await createGroup(payload, AREA, name),
      summary: `${LABEL}${locale === "id" ? "ringkasan" : "summary"} ${name} ${searchWord}`,
      publicationType: typeId ?? (await firstId(payload, "publication-types")),
      topics: [await firstId(payload, "topics")],
      authors: [await firstId(payload, "authors")],
      accessLevel: "public",
      // Newer than any real record, so the fixture leads the first page of the index.
      publishedAt: publishedAt ?? (locale === "id" ? "2098-03-05T03:00:00.000Z" : "2098-03-06T03:00:00.000Z"),
      files: fileNames.map((key) => {
        const id = files.get(key);
        if (id === undefined) throw new Error(`file ${key} not created`);
        return id;
      }),
    };
    await payload.create({ collection: "publications", data: { ...data, _status: "published" }, depth: 0, overrideAccess: true });
  }

  // Staff: a fixture Editor (never the Owner).
  const secrets: E2eSecrets = { editorPassword: randomPassword(), userPassword: "" };
  const editorEmail = areaEmail(AREA, "editor");
  await payload.create({ collection: "users", data: { email: editorEmail, password: secrets.editorPassword, role: "editor" }, overrideAccess: true });

  // Public account: confirmed, so it can log in and download a `registered` file.
  const user = await createAuthUser(AUTH_AREA, "reader");
  secrets.userPassword = user.password;

  // Publications (words no other record uses; synthetic).
  const idWord = "qeblorand";
  const enWord = "vizmerlant";
  const pub: E2ePublication = {
    slug: slug("pub"),
    title: `${LABEL}Publikasi ${idWord}`,
    searchWord: idWord,
    publicFileLabel: await upload("pubfile", "public", "id"),
    registeredFileLabel: await upload("regfile", "registered", "id"),
  };
  const enPub: E2ePublication = {
    slug: slug("enpub"),
    title: `${LABEL}Publication ${enWord}`,
    searchWord: enWord,
    publicFileLabel: await upload("enpubfile", "public", "en"),
    registeredFileLabel: await upload("enregfile", "registered", "en"),
  };
  await publish("pub", pub.title, idWord, "id", ["pubfile", "regfile"]);
  await publish("enpub", enPub.title, enWord, "en", ["enpubfile", "enregfile"]);

  // A second active Publication Type with one ID publication, so the homepage shows two tabs (M8-01, tab keyboard test).
  const typeTwo = await payload.create({
    collection: "publication-types",
    data: { name: `${LABEL}Jenis Dua`, slug: slug("type-two") },
    locale: "id",
    overrideAccess: true,
  });
  await payload.update({ collection: "publication-types", id: typeTwo.id, data: { name: `${LABEL}Type Two` }, locale: "en", overrideAccess: true });
  await payload.update({ collection: "publication-types", id: typeTwo.id, data: { isActive: true }, locale: "id", overrideAccess: true });
  await publish("tabpub", `${LABEL}Publikasi tab dua`, "nolvaxeri", "id", [], typeTwo.id, "2098-03-04T03:00:00.000Z");

  // Learning Hub: a fixture Topic, a video and a guide, each with an EN version.
  const topicName: Record<Locale, string> = { id: `${LABEL}Topik`, en: `${LABEL}Topic EN` };
  const topic = await payload.create({
    collection: "topics",
    data: { name: topicName.id, slug: slug("topic"), description: `${LABEL}Deskripsi topik` },
    locale: "id",
    overrideAccess: true,
  });
  await payload.update({ collection: "topics", id: topic.id, data: { name: topicName.en, description: `${LABEL}Topic description` }, locale: "en", overrideAccess: true });
  await payload.update({ collection: "topics", id: topic.id, data: { isActive: true }, locale: "id", overrideAccess: true });

  const guideSlug: Record<Locale, string> = { id: slug("panduan"), en: slug("guide") };
  const videoTitle: Record<Locale, string> = { id: `${LABEL}id Video`, en: `${LABEL}en Video` };
  const guideTitle: Record<Locale, string> = { id: `${LABEL}id Panduan`, en: `${LABEL}en Guide` };
  const guideHeading: Record<Locale, string> = { id: `${LABEL}id Bagian satu`, en: `${LABEL}en Section one` };

  type Base = Pick<LearningResource, "type" | "materialLanguage"> & Partial<LearningResource>;
  async function resource(input: Base): Promise<number> {
    const data = { topic: topic.id, ...input, _status: "published" } as Omit<LearningResource, "id" | "createdAt" | "updatedAt">;
    const created = await payload.create({ collection: "learning-resources", locale: "id", data, depth: 0, overrideAccess: true });
    return created.id;
  }
  async function english(id: number, data: Partial<LearningResource>): Promise<void> {
    await payload.update({ collection: "learning-resources", id, locale: "en", data: { ...data, _status: "published" }, depth: 0, overrideAccess: true });
    await payload.update({ collection: "learning-resources", id, locale: "id", data: { enReady: true, _status: "published" }, depth: 0, overrideAccess: true });
  }
  const video = await resource({
    type: "video",
    materialLanguage: "id",
    title: videoTitle.id,
    summary: `${LABEL}id ringkasan video`,
    youtubeId: `https://www.youtube.com/watch?v=${SYNTHETIC_VIDEO_ID}`,
    publishedAt: "2098-01-03T00:00:00.000Z",
  });
  await english(video, { title: videoTitle.en, summary: `${LABEL}en video summary` });
  const guide = await resource({
    type: "guide",
    materialLanguage: "id",
    title: guideTitle.id,
    summary: `${LABEL}id ringkasan panduan`,
    slug: guideSlug.id,
    publishedAt: "2098-01-05T00:00:00.000Z",
    sections: [{ label: `${LABEL}id Label`, heading: guideHeading.id, body: `${LABEL}id isi bagian satu` }],
  } as Base);
  await english(guide, {
    title: guideTitle.en,
    summary: `${LABEL}en guide summary`,
    slug: guideSlug.en,
    sections: [{ label: `${LABEL}en Label`, heading: guideHeading.en, body: `${LABEL}en section one text` }],
  } as Partial<LearningResource>);

  // Toolkit with one ready PDF (M4-01: its page and the catalog's Toolkit section are audited).
  const toolkitSlug: Record<Locale, string> = { id: slug("perangkat"), en: slug("toolkit") };
  const toolkitTitle: Record<Locale, string> = { id: `${LABEL}id Perangkat`, en: `${LABEL}en Toolkit` };
  const toolkitPdf = fixturePdf("e2e toolkit");
  const toolkitFile = await payload.create({
    collection: "toolkit-files",
    data: { label: `${LABEL}id Berkas perangkat`, language: "id", status: "ready" },
    file: { data: toolkitPdf, mimetype: "application/pdf", name: `${PREFIX}toolkit.pdf`, size: toolkitPdf.length },
    locale: "id",
    depth: 0,
    overrideAccess: true,
  });
  await payload.update({ collection: "toolkit-files", id: toolkitFile.id, locale: "en", data: { label: `${LABEL}en Toolkit file` }, depth: 0, overrideAccess: true });
  const toolkit = await resource({
    type: "toolkit",
    materialLanguage: "id",
    title: toolkitTitle.id,
    summary: `${LABEL}id ringkasan perangkat`,
    slug: toolkitSlug.id,
    publishedAt: "2098-01-07T00:00:00.000Z",
    files: [toolkitFile.id],
    sections: [{ label: `${LABEL}id Label perangkat` }],
  } as Base);
  await english(toolkit, {
    title: toolkitTitle.en,
    summary: `${LABEL}en toolkit summary`,
    slug: toolkitSlug.en,
    sections: [{ label: `${LABEL}en Toolkit label` }],
  } as Partial<LearningResource>);

  // Events (M8-02): one upcoming with an external registration link and one past, each with an EN version.
  const eventsFacts = {} as E2eFacts["events"];
  for (const [key, name, start, registerUrl] of [
    ["upcoming", "acara", "2098-03-10T02:00:00.000Z", "https://example.invalid/daftar-e2e"],
    ["past", "acara-lalu", "2001-05-05T03:00:00.000Z", "https://example.invalid/daftar-e2e-lalu"],
  ] as const) {
    const eventSlug: Record<Locale, string> = { id: slug(name), en: slug(`event-${key}`) };
    const eventTitle: Record<Locale, string> = { id: `${LABEL}id Acara ${key}`, en: `${LABEL}en Event ${key}` };
    const event = await payload.create({
      collection: "events",
      locale: "id",
      data: {
        title: eventTitle.id,
        slug: eventSlug.id,
        summary: `${LABEL}id ringkasan acara ${key}`,
        location: `${LABEL}id tempat`,
        startsAt: start,
        startsAt_tz: "Asia/Makassar",
        registrationUrl: registerUrl,
        _status: "published",
      },
      depth: 0,
      overrideAccess: true,
    });
    await payload.update({
      collection: "events",
      id: event.id,
      locale: "en",
      data: { title: eventTitle.en, slug: eventSlug.en, summary: `${LABEL}en event summary ${key}`, location: `${LABEL}en place`, _status: "published" },
      depth: 0,
      overrideAccess: true,
    });
    await payload.update({ collection: "events", id: event.id, locale: "id", data: { enReady: true, _status: "published" }, depth: 0, overrideAccess: true });
    eventsFacts[key] = { slug: eventSlug, title: eventTitle, registerUrl };
  }
  // Join (M8-03): one published position in both locales. The form switch is turned on here;
  // scripts/test-e2e.ts restores it at the end and turns it off for the closed-state specs.
  const joinSlug: Record<Locale, string> = { id: slug("magang"), en: slug("internship") };
  const joinTitle: Record<Locale, string> = { id: `${LABEL}id Magang riset`, en: `${LABEL}en Research internship` };
  const opportunity = await payload.create({
    collection: "opportunities",
    locale: "id",
    data: {
      title: joinTitle.id,
      slug: joinSlug.id,
      summary: `${LABEL}id ringkasan magang`,
      location: `${LABEL}id Jakarta`,
      sections: [{ heading: `${LABEL}id Tugas`, body: `${LABEL}id isi tugas` }],
      _status: "published",
    },
    depth: 0,
    overrideAccess: true,
  });
  await payload.update({
    collection: "opportunities",
    id: opportunity.id,
    locale: "en",
    data: {
      title: joinTitle.en,
      slug: joinSlug.en,
      summary: `${LABEL}en internship summary`,
      location: `${LABEL}en Jakarta`,
      sections: [{ heading: `${LABEL}en Tasks`, body: `${LABEL}en tasks text` }],
      _status: "published",
    },
    depth: 0,
    overrideAccess: true,
  });
  await payload.update({ collection: "opportunities", id: opportunity.id, locale: "id", data: { enReady: true, _status: "published" }, depth: 0, overrideAccess: true });
  await setApplicationsOpen(payload, true);
  return {
    facts: {
      editorEmail,
      userEmail: user.email,
      pub,
      enPub,
      hub: {
        topicName,
        video: { title: videoTitle },
        guide: { slug: guideSlug, title: guideTitle, heading: guideHeading },
        toolkit: { slug: toolkitSlug, title: toolkitTitle },
      },
      events: eventsFacts,
      join: { slug: joinSlug, title: joinTitle, applicantEmail: areaEmail(AREA, "applicant") },
    },
    secrets,
  };
}
