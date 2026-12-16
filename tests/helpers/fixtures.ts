import { randomBytes } from "node:crypto";
import type { Payload } from "payload";

/**
 * Fixture isolation on the test database (M3-10, Owner 2026-11-11, P2 A; the
 * local test database since M4 PR-2, DECISIONS §2.23 decision 7). The Auth and
 * Storage areas still write `fixture-test-` users and objects to `mahira.id`.
 *
 * Every record a test writes carries a prefix the existing data does not use
 * (`fixture-m2-*`, `fixture-topic-*`, `fixture-type-*`, `fixture-author-*`,
 * `[FIXTURE] ...`): slugs, uploaded file names (M3-08, also the bucket
 * object names) and email local parts start with
 * `fixture-test-<area>-`, emails end with `@example.invalid`, labels and
 * titles start with `[FIXTURE] test <area> `. Cleanup deletes only records
 * with the prefix of its own area, at the start and at the end of a file.
 *
 * The Owner's account is never returned: ownerState() gives counts and the
 * role only; ownerIdForRolledBackTransaction() is for writes inside a
 * transaction that is always rolled back.
 */
export const ROOT_PREFIX = "fixture-test-";
export const LABEL_ROOT = "[FIXTURE] test ";
export const EMAIL_DOMAIN = "@example.invalid";

export type Area =
  | "about"
  | "access"
  | "account-pages"
  | "admin"
  | "applications"
  | "auth-boundary"
  | "cleanup"
  | "detail"
  | "downloads"
  | "e2e"
  | "events"
  | "guard"
  | "home"
  | "index"
  | "join"
  | "learning-hub"
  | "locale"
  | "preview"
  | "race"
  | "redirect"
  | "registered"
  | "search"
  | "seo"
  | "toolkits"
  | "workflow";

export function areaPrefix(area: Area): string {
  return `${ROOT_PREFIX}${area}-`;
}

export function areaLabel(area: Area): string {
  return `${LABEL_ROOT}${area} `;
}

export function areaEmail(area: Area, name: string): string {
  return `${areaPrefix(area)}${name}${EMAIL_DOMAIN}`;
}

/** Random, in memory only; never printed. */
export function randomPassword(): string {
  return randomBytes(24).toString("base64url");
}

export function isTestEmail(email: string, prefix: string = ROOT_PREFIX): boolean {
  return email.startsWith(prefix) && email.endsWith(EMAIL_DOMAIN);
}

type SlugCollection = "publications" | "topics" | "publication-types" | "authors" | "publication-slugs";

async function slugIds(payload: Payload, collection: SlugCollection, prefix: string): Promise<number[]> {
  // `like` is a case-insensitive "contains" in the Postgres adapter, so the
  // prefix is checked again in code.
  const where = { slug: { like: prefix } };
  const ids = new Set<number>();
  const records = await payload.find({ collection, where, depth: 0, pagination: false, overrideAccess: true });
  for (const doc of records.docs) if (doc.slug.startsWith(prefix)) ids.add(doc.id);
  if (collection === "publications") {
    // The latest version can differ from the record (pending draft).
    const latest = await payload.find({ collection, where, depth: 0, draft: true, pagination: false, overrideAccess: true });
    for (const doc of latest.docs) if (doc.slug.startsWith(prefix)) ids.add(doc.id);
  }
  return [...ids];
}

async function groupIds(payload: Payload, label: string): Promise<number[]> {
  const groups = await payload.find({
    collection: "translation-groups",
    where: { label: { like: label } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  });
  return groups.docs.filter((doc) => doc.label.startsWith(label)).map((doc) => doc.id);
}

/** Publication files (M3-08) whose stored filename starts with the prefix. */
async function fileIds(payload: Payload, prefix: string): Promise<number[]> {
  const files = await payload.find({
    collection: "publication-files",
    where: { filename: { like: prefix } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    select: { filename: true },
  });
  return files.docs.filter((doc) => typeof doc.filename === "string" && doc.filename.startsWith(prefix)).map((doc) => doc.id);
}

/** Toolkit files (M3-13) whose stored filename starts with the prefix. */
async function toolkitFileIds(payload: Payload, prefix: string): Promise<number[]> {
  const files = await payload.find({
    collection: "toolkit-files",
    where: { filename: { like: prefix } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    select: { filename: true },
  });
  return files.docs.filter((doc) => typeof doc.filename === "string" && doc.filename.startsWith(prefix)).map((doc) => doc.id);
}

/**
 * Learning Hub resources (M3-11) whose slug starts with the prefix or whose
 * title starts with the label, in either locale (slug and title are
 * localized; videos have no slug), in the record or its latest version
 * (a pending draft).
 */
async function resourceIds(payload: Payload, prefix: string, label: string): Promise<number[]> {
  const ids = new Set<number>();
  for (const locale of ["id", "en"] as const) {
    for (const draft of [false, true]) {
      const found = await payload.find({
        collection: "learning-resources",
        where: { or: [{ slug: { like: prefix } }, { title: { like: label } }] },
        locale,
        fallbackLocale: false,
        draft,
        depth: 0,
        pagination: false,
        overrideAccess: true,
        select: { slug: true, title: true },
      });
      for (const doc of found.docs) {
        const slug: unknown = doc.slug;
        const title: unknown = doc.title;
        if ((typeof slug === "string" && slug.startsWith(prefix)) || (typeof title === "string" && title.startsWith(label))) ids.add(doc.id);
      }
    }
  }
  return [...ids];
}

/**
 * Events (M8-02) whose slug starts with the prefix or whose title starts with
 * the label, in either locale (slug and title are localized), in the record
 * or its latest version (a pending draft).
 */
async function eventIds(payload: Payload, prefix: string, label: string): Promise<number[]> {
  const ids = new Set<number>();
  for (const locale of ["id", "en"] as const) {
    for (const draft of [false, true]) {
      const found = await payload.find({
        collection: "events",
        where: { or: [{ slug: { like: prefix } }, { title: { like: label } }] },
        locale,
        fallbackLocale: false,
        draft,
        depth: 0,
        pagination: false,
        overrideAccess: true,
        select: { slug: true, title: true },
      });
      for (const doc of found.docs) {
        const slug: unknown = doc.slug;
        const title: unknown = doc.title;
        if ((typeof slug === "string" && slug.startsWith(prefix)) || (typeof title === "string" && title.startsWith(label))) ids.add(doc.id);
      }
    }
  }
  return [...ids];
}

/**
 * Join opportunities (M8-03) whose slug starts with the prefix or whose title
 * starts with the label, in either locale (slug and title are localized), in
 * the record or its latest version (a pending draft).
 */
async function opportunityIds(payload: Payload, prefix: string, label: string): Promise<number[]> {
  const ids = new Set<number>();
  for (const locale of ["id", "en"] as const) {
    for (const draft of [false, true]) {
      const found = await payload.find({
        collection: "opportunities",
        where: { or: [{ slug: { like: prefix } }, { title: { like: label } }] },
        locale,
        fallbackLocale: false,
        draft,
        depth: 0,
        pagination: false,
        overrideAccess: true,
        select: { slug: true, title: true },
      });
      for (const doc of found.docs) {
        const slug: unknown = doc.slug;
        const title: unknown = doc.title;
        if ((typeof slug === "string" && slug.startsWith(prefix)) || (typeof title === "string" && title.startsWith(label))) ids.add(doc.id);
      }
    }
  }
  return [...ids];
}

/** Join applications (M8-03) whose email is a test email with the prefix. */
async function applicationIds(payload: Payload, prefix: string): Promise<number[]> {
  const found = await payload.find({
    collection: "applications",
    where: { email: { like: prefix } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    select: { email: true },
  });
  return found.docs.filter((doc) => typeof doc.email === "string" && isTestEmail(doc.email, prefix)).map((doc) => doc.id);
}

/** Application CVs (M8-03) whose stored filename (the object key in the bucket `applications`) starts with the prefix. */
async function applicationCvIds(payload: Payload, prefix: string): Promise<number[]> {
  const files = await payload.find({
    collection: "application-cvs",
    where: { filename: { like: prefix } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    select: { filename: true },
  });
  return files.docs.filter((doc) => typeof doc.filename === "string" && doc.filename.startsWith(prefix)).map((doc) => doc.id);
}

/**
 * The open/close switch of the Join form (`join-settings` global, M8-03).
 * Tests that change it read it first and set it back in `after()`.
 */
export async function readApplicationsOpen(payload: Payload): Promise<boolean> {
  const settings = await payload.findGlobal({ slug: "join-settings", depth: 0, overrideAccess: true });
  return settings.applicationsOpen === true;
}

export async function setApplicationsOpen(payload: Payload, open: boolean): Promise<void> {
  await payload.updateGlobal({ slug: "join-settings", data: { applicationsOpen: open }, depth: 0, overrideAccess: true });
}

async function userIds(payload: Payload, prefix: string): Promise<number[]> {
  const users = await payload.find({
    collection: "users",
    where: { email: { like: prefix } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  });
  return users.docs.filter((doc) => isTestEmail(doc.email, prefix)).map((doc) => doc.id);
}

export type FixtureCounts = {
  publications: number;
  /** Slug history rows (M3-07); the Publication beforeDelete hook removes a record's rows. */
  publicationSlugs: number;
  /** Publication files (M3-08, filename prefix); deleting one also deletes its bucket object. */
  publicationFiles: number;
  /** Learning Hub resources (M3-11, slug prefix or title label in either locale). */
  learningResources: number;
  /** Events (M8-02, slug prefix or title label in either locale). */
  events: number;
  /** Toolkit files (M3-13, filename prefix); deleting one also deletes its bucket object under `toolkits/`. */
  toolkitFiles: number;
  /** Join opportunities (M8-03, slug prefix or title label in either locale). */
  opportunities: number;
  /** Join applications (M8-03, test email with the prefix). */
  applications: number;
  /** Application CVs (M8-03, filename prefix); deleting one also deletes its object in the bucket `applications`. */
  applicationCvs: number;
  translationGroups: number;
  topics: number;
  publicationTypes: number;
  authors: number;
  users: number;
};

/**
 * t.diagnostic() from a before/after hook. Node 26 gives hooks a
 * SuiteContext with diagnostic(); the installed @types/node (20.x) does not
 * declare it there.
 */
export function hookNote(context: unknown, message: string): void {
  const diagnostic = (context as { diagnostic?: (text: string) => void }).diagnostic;
  if (typeof diagnostic === "function") diagnostic.call(context, message);
}

export function totalOf(counts: FixtureCounts): number {
  return Object.values(counts).reduce((sum, value) => sum + value, 0);
}

export function formatCounts(counts: FixtureCounts): string {
  return Object.entries(counts)
    .map(([name, value]) => `${name}=${value}`)
    .join(" ");
}

/**
 * Deletes this area's fixtures: slug history rows with the area prefix first
 * (M3-07; normally the Publication beforeDelete hook already removes them,
 * this keeps cleanup working while that hook is deliberately broken), then
 * publications (a used Translation Group cannot be deleted), then the area's
 * publication files (M3-08, only the `downloads` area creates them; after
 * the publications, because a file on a live publication cannot be deleted;
 * the storage plugin deletes each file's bucket object), then the area's
 * authors (only the `search` area creates authors, M3-06; the others reuse an
 * existing one).
 */
export async function cleanupArea(payload: Payload, area: Area): Promise<FixtureCounts> {
  const prefix = areaPrefix(area);
  const counts: FixtureCounts = {
    publications: 0,
    publicationSlugs: 0,
    publicationFiles: 0,
    learningResources: 0,
    events: 0,
    toolkitFiles: 0,
    opportunities: 0,
    applications: 0,
    applicationCvs: 0,
    translationGroups: 0,
    topics: 0,
    publicationTypes: 0,
    authors: 0,
    users: 0,
  };
  for (const id of await slugIds(payload, "publication-slugs", prefix)) {
    await payload.delete({ collection: "publication-slugs", id, overrideAccess: true });
    counts.publicationSlugs++;
  }
  for (const id of await slugIds(payload, "publications", prefix)) {
    await payload.delete({ collection: "publications", id, overrideAccess: true });
    counts.publications++;
  }
  for (const id of await fileIds(payload, prefix)) {
    await payload.delete({ collection: "publication-files", id, overrideAccess: true });
    counts.publicationFiles++;
  }
  // Before the topics they point to (M3-11, area learning-hub).
  for (const id of await resourceIds(payload, prefix, areaLabel(area))) {
    await payload.delete({ collection: "learning-resources", id, overrideAccess: true });
    counts.learningResources++;
  }
  for (const id of await eventIds(payload, prefix, areaLabel(area))) {
    await payload.delete({ collection: "events", id, overrideAccess: true });
    counts.events++;
  }
  // After the resources (M3-13): a file on a live toolkit cannot be deleted;
  // the storage plugin deletes each file's bucket object.
  for (const id of await toolkitFileIds(payload, prefix)) {
    await payload.delete({ collection: "toolkit-files", id, overrideAccess: true });
    counts.toolkitFiles++;
  }
  // M8-03: applications first (each points to its CV and its opportunity),
  // then the CVs (the storage plugin deletes each object in the bucket
  // `applications`), then the opportunities.
  for (const id of await applicationIds(payload, prefix)) {
    await payload.delete({ collection: "applications", id, overrideAccess: true });
    counts.applications++;
  }
  for (const id of await applicationCvIds(payload, prefix)) {
    await payload.delete({ collection: "application-cvs", id, overrideAccess: true });
    counts.applicationCvs++;
  }
  for (const id of await opportunityIds(payload, prefix, areaLabel(area))) {
    await payload.delete({ collection: "opportunities", id, overrideAccess: true });
    counts.opportunities++;
  }
  for (const id of await slugIds(payload, "authors", prefix)) {
    await payload.delete({ collection: "authors", id, overrideAccess: true });
    counts.authors++;
  }
  for (const id of await groupIds(payload, areaLabel(area))) {
    await payload.delete({ collection: "translation-groups", id, overrideAccess: true });
    counts.translationGroups++;
  }
  for (const id of await slugIds(payload, "topics", prefix)) {
    await payload.delete({ collection: "topics", id, overrideAccess: true });
    counts.topics++;
  }
  for (const id of await slugIds(payload, "publication-types", prefix)) {
    await payload.delete({ collection: "publication-types", id, overrideAccess: true });
    counts.publicationTypes++;
  }
  for (const id of await userIds(payload, prefix)) {
    await payload.delete({ collection: "users", id, overrideAccess: true });
    counts.users++;
  }
  return counts;
}

/** Records with the test prefix (all areas by default). Read only. */
export async function countLeftovers(payload: Payload, area?: Area): Promise<FixtureCounts> {
  const prefix = area ? areaPrefix(area) : ROOT_PREFIX;
  const label = area ? areaLabel(area) : LABEL_ROOT;
  return {
    publications: (await slugIds(payload, "publications", prefix)).length,
    publicationSlugs: (await slugIds(payload, "publication-slugs", prefix)).length,
    publicationFiles: (await fileIds(payload, prefix)).length,
    learningResources: (await resourceIds(payload, prefix, label)).length,
    events: (await eventIds(payload, prefix, label)).length,
    toolkitFiles: (await toolkitFileIds(payload, prefix)).length,
    opportunities: (await opportunityIds(payload, prefix, label)).length,
    applications: (await applicationIds(payload, prefix)).length,
    applicationCvs: (await applicationCvIds(payload, prefix)).length,
    translationGroups: (await groupIds(payload, label)).length,
    topics: (await slugIds(payload, "topics", prefix)).length,
    publicationTypes: (await slugIds(payload, "publication-types", prefix)).length,
    authors: (await slugIds(payload, "authors", prefix)).length,
    users: (await userIds(payload, prefix)).length,
  };
}

export type OwnerState = { users: number; nonFixtureUsers: number; ownerRole: string | null };

async function nonFixtureUsers(payload: Payload) {
  const users = await payload.find({ collection: "users", depth: 0, pagination: false, overrideAccess: true });
  return { total: users.totalDocs, others: users.docs.filter((doc) => !isTestEmail(doc.email)) };
}

/** Counts and the Owner's role; never an email or an id. */
export async function ownerState(payload: Payload): Promise<OwnerState> {
  const { total, others } = await nonFixtureUsers(payload);
  return { users: total, nonFixtureUsers: others.length, ownerRole: others.length === 1 ? (others[0]?.role ?? null) : null };
}

export function ownerIntact(state: OwnerState): boolean {
  return state.users === 1 && state.nonFixtureUsers === 1 && state.ownerRole === "admin";
}

export function describeOwner(state: OwnerState): string {
  return `users=${state.users} nonFixtureUsers=${state.nonFixtureUsers} ownerIsAdmin=${state.ownerRole === "admin"}`;
}

/**
 * Throws unless the database holds exactly one user, a non-fixture Admin
 * (the Owner). Run before any fixture is written and after cleanup.
 */
export async function assertOwnerIntact(payload: Payload): Promise<OwnerState> {
  const state = await ownerState(payload);
  if (!ownerIntact(state)) {
    throw new Error(`Owner guard failed (expected users=1, the only user a non-fixture Admin): ${describeOwner(state)}`);
  }
  return state;
}

/**
 * The Owner's id, for Local API calls inside a transaction that is always
 * rolled back. Never print it or pass it to an assertion.
 */
export async function ownerIdForRolledBackTransaction(payload: Payload): Promise<number> {
  const { others } = await nonFixtureUsers(payload);
  const owner = others.length === 1 ? others[0] : undefined;
  if (!owner || owner.role !== "admin") throw new Error("Owner guard failed: no single non-fixture Admin");
  return owner.id;
}

/** First existing record (lowest id) that is not a test fixture, to reuse as a relation. */
export async function firstId(payload: Payload, collection: "authors" | "topics" | "publication-types"): Promise<number> {
  const found = await payload.find({ collection, limit: 50, depth: 0, sort: "id", overrideAccess: true });
  const doc = found.docs.find((candidate) => !candidate.slug.startsWith(ROOT_PREFIX));
  if (!doc) throw new Error(`No existing ${collection} record to reuse`);
  return doc.id;
}

export async function createGroup(payload: Payload, area: Area, name: string): Promise<number> {
  const group = await payload.create({
    collection: "translation-groups",
    data: { label: `${areaLabel(area)}${name}` },
    overrideAccess: true,
  });
  return group.id;
}
