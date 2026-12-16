import path from "node:path";
import { fileURLToPath } from "node:url";
import { postgresAdapter } from "@payloadcms/db-postgres";
import { s3Storage } from "@payloadcms/storage-s3";
import { buildConfig, type DatabaseAdapterObj } from "payload";
import { DEFAULT_LOCALE } from "../lib/i18n/locales";
import { ApplicationCvs } from "./collections/ApplicationCvs";
import { Applications } from "./collections/Applications";
import { Authors } from "./collections/Authors";
import { Events } from "./collections/Events";
import { staffRoleOf } from "./access/roles";
import { LearningResources } from "./collections/LearningResources";
import { Media } from "./collections/Media";
import { Opportunities } from "./collections/Opportunities";
import { PublicationFiles } from "./collections/PublicationFiles";
import { Publications } from "./collections/Publications";
import { PublicationSlugs } from "./collections/PublicationSlugs";
import { PublicationTypes } from "./collections/PublicationTypes";
import { ToolkitFiles } from "./collections/ToolkitFiles";
import { Topics } from "./collections/Topics";
import { TranslationGroups } from "./collections/TranslationGroups";
import { Users } from "./collections/Users";
import { csrfOrigins } from "./csrf";
import { databaseSsl } from "./db/ssl";
import { About } from "./globals/About";
import { JoinSettings } from "./globals/JoinSettings";
import { LearningHub } from "./globals/LearningHub";
import { readCmsEnv } from "./env";
import { APPLICATIONS_BUCKET, FILES_BUCKET, MEDIA_BUCKET, SIGNED_DOWNLOAD_TTL_SECONDS, TOOLKIT_FILES_PREFIX, mediaFileUrl, storageClientConfig } from "./storage";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(dirname, "..");

// null = CMS off (no CMS env; Vercel Production follows the same rule since
// M4 PR-2). See ./env.ts.
const cms = readCmsEnv();

// Supabase Storage of the APP project (mahira.id), S3-compatible endpoint.
// The S3 access keys bypass Storage RLS: server-only, never NEXT_PUBLIC_*.
const appSupabaseUrl = cms ? cms.APP_SUPABASE_URL.replace(/\/+$/, "") : "";
// One S3 client config for both buckets, shared with the public download
// signer (./storage.ts). Empty while the CMS is off.
const storageConfig = cms ? storageClientConfig(cms) : {};

/**
 * Keeps the process alive when the database connect of `payload.init` fails
 * (Owner 2026-11-12, item 1b answer 3 a, DECISIONS §2.9).
 *
 * `@payloadcms/db-postgres` 3.93.0 rejects its internal `initializing`
 * promise when the connect fails (`dist/connect.js`), and nothing awaits that
 * promise during init. The unhandled rejection made Vercel exit the function
 * instance (exit 128) and fail every request on it. With a handler attached,
 * `getPayload` still throws a catchable init error for that request only, the
 * next request retries init, and code that awaits `initializing` (drizzle
 * `beginTransaction`) still sees the rejection. `initializing` is not public
 * API: re-check on every Payload upgrade (DEC-006).
 */
function handleInitFailure<T>(db: DatabaseAdapterObj<T>): DatabaseAdapterObj<T> {
  const init = db.init;
  return {
    ...db,
    init: (args) => {
      const adapter = init(args);
      const initializing: unknown = (adapter as { initializing?: unknown }).initializing;
      if (initializing instanceof Promise) initializing.catch(() => undefined);
      return adapter;
    },
  };
}

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: repoRoot,
      importMapFile: path.resolve(repoRoot, "app", "(payload)", "admin", "importMap.js"),
    },
  },
  // PublicationSlugs last: Payload names compound indexes by column, so the
  // second (locale, slug) index gets a suffix; publications keeps
  // `locale_slug_idx` only while it is built first.
  collections: [
    Users,
    Publications,
    Authors,
    Topics,
    PublicationTypes,
    TranslationGroups,
    Media,
    PublicationFiles,
    PublicationSlugs,
    // M3-11 (DECISIONS §2.16): Learning Hub resources, after the existing
    // collections so their tables and index names stay as they are.
    LearningResources,
    // M3-13 (DECISIONS §2.16 decision 9, §2.17): toolkit PDFs, last for the same reason.
    ToolkitFiles,
    // M8-02 (DECISIONS §2.27): events, last so the existing table and index names stay.
    Events,
    // M8-03 (DECISIONS §2.27): Join opportunities, application CVs and
    // applications, last for the same reason.
    Opportunities,
    ApplicationCvs,
    Applications,
  ],
  // M3-09 (DECISIONS §2.15 decision 1): the About page, one localized global.
  // M3-12 (DECISIONS §2.16 decision 10A): texts of the Learning Hub catalog.
  // M8-03 (DECISIONS §2.27): the Join form open/close switch.
  globals: [About, LearningHub, JoinSettings],
  plugins: [
    s3Storage({
      enabled: cms !== null,
      // Keeps the url, prefix and _objectKey fields when the plugin is off, so
      // the schema is the same with the CMS on or off.
      alwaysInsertFields: true,
      // M4 PR-2 (DECISIONS §2.23 decision 12): the public cover bucket
      // `media`, without a prefix (./storage.ts MEDIA_BUCKET; migration
      // 20261129_120000_m4_media_prefix).
      bucket: MEDIA_BUCKET,
      collections: {
        media: {
          // Public bucket: serve files directly from Supabase, not via /api/media/file.
          disablePayloadAccessControl: true,
          generateFileURL: ({ filename, prefix }) => mediaFileUrl(appSupabaseUrl, filename, prefix),
        },
      },
      config: storageConfig,
    }),
    // M3-08 (DECISIONS §2.14): private bucket for publication files.
    // - Payload access control stays on, so the adapter's handler serves
    //   `/api/publication-files/file/<name>` to staff only (signed 302). The
    //   public download route signs its own GET with `attachment`
    //   (lib/cms/publication-file-storage.ts), not through this handler.
    // - signedDownloads: the handler answers 302 to a GET URL signed for
    //   SIGNED_DOWNLOAD_TTL_SECONDS instead of streaming through the function.
    // - clientUploads: the admin uploads browser → bucket with a presigned
    //   PUT (Vercel Function bodies stop at 4.5 MB); the presign endpoint
    //   `/api/storage-s3-generate-signed-url` is for Editor/Admin only.
    // - M3-13 (DECISIONS §2.16 decision 9): toolkit files in the same
    //   bucket under `toolkits/`, with the same handler, TTL and client
    //   uploads; the toolkit download route signs its own attachment GET.
    s3Storage({
      enabled: cms !== null,
      alwaysInsertFields: true,
      bucket: FILES_BUCKET,
      clientUploads: { access: ({ req }) => staffRoleOf(req) !== null },
      collections: {
        "publication-files": {
          signedDownloads: { expiresIn: SIGNED_DOWNLOAD_TTL_SECONDS },
        },
        "toolkit-files": {
          prefix: TOOLKIT_FILES_PREFIX,
          signedDownloads: { expiresIn: SIGNED_DOWNLOAD_TTL_SECONDS },
        },
      },
      config: storageConfig,
    }),
    // M8-03 (DECISIONS §2.27, Owner answer 14): private bucket for the CVs
    // of Join applications. Payload access control stays on, so
    // `/api/application-cvs/file/<name>` serves Admin only (signed 302 for
    // SIGNED_DOWNLOAD_TTL_SECONDS). No clientUploads: the form endpoint
    // uploads on the server (a CV is at most 2 MB).
    s3Storage({
      enabled: cms !== null,
      alwaysInsertFields: true,
      bucket: APPLICATIONS_BUCKET,
      collections: {
        "application-cvs": {
          signedDownloads: { expiresIn: SIGNED_DOWNLOAD_TTL_SECONDS },
        },
      },
      config: storageConfig,
    }),
  ],
  localization: {
    locales: [
      { code: "id", label: "Bahasa Indonesia" },
      { code: "en", label: "English" },
    ],
    // Payload requires a default locale for field-level localization. Owner
    // 2026-11-10, P4c (i): the site default locale is "id", used here and for
    // `/` only; no content fallback (fallback: false).
    defaultLocale: DEFAULT_LOCALE,
    fallback: false,
  },
  graphQL: {
    disable: true,
  },
  // M4 PR-2 (SECURITY-REVIEW-M4 §5 O1, Owner answer A): origins whose
  // requests may carry the staff cookie; cross-site requests count as
  // anonymous (./csrf.ts).
  csrf: csrfOrigins(process.env),
  // CMS off: an empty secret makes payload.init throw before any DB
  // connection, so Payload denies even if proxy.ts were bypassed.
  secret: cms?.PAYLOAD_SECRET ?? "",
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  db: handleInitFailure(
    postgresAdapter({
      pool: {
        connectionString: cms?.CMS_SUPABASE_DATABASE_URI,
        // TLS verified against Supabase Root 2021 CA (M3-00 U1 S1); none only
        // for the loopback test database (M4 PR-2, ./db/ssl.ts). The URI must
        // not contain `sslmode`; pg would replace this `ssl` object.
        ssl: databaseSsl(cms?.CMS_SUPABASE_DATABASE_URI),
        // Pool limits per process (Owner 2026-11-12, item 1b answer 2 a). The
        // pg-pool defaults (10 clients, wait forever) filled the 15-client
        // Supabase session pooler from Vercel Preview. Payload keeps 1 client
        // checked out after connect, so 4 serve queries; idle ones close after
        // 5 s; a request that waits 10 s for a client fails instead of hanging
        // until the function timeout.
        max: 5,
        idleTimeoutMillis: 5_000,
        connectionTimeoutMillis: 10_000,
      },
      // Schema changes only through committed migrations; never dev push.
      push: false,
      migrationDir: path.resolve(dirname, "migrations"),
    }),
  ),
});
