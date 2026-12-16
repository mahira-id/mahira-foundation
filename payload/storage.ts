import type { S3ClientConfig } from "@aws-sdk/client-s3";

import type { CmsEnv } from "./env";

/**
 * Server-only. Supabase Storage of the APP project (mahira.id) through its
 * S3-compatible endpoint, shared by the storage adapter in
 * payload/payload.config.ts and the public download signer in
 * lib/cms/publication-file-storage.ts, so both use one endpoint, region and
 * key set. The S3 access keys bypass Storage RLS: server-only, never
 * NEXT_PUBLIC_*.
 */

/**
 * Private bucket of `publication-files` (M3-08, DECISIONS §2.14 items 2, 5),
 * created by the Owner: not public, 50 MB limit, application/pdf only.
 * Since M4 the APP project is production (DECISIONS §2.22 decision 3);
 * local test runs still write `fixture-test-*` objects here with their own
 * key pair (§2.23 decision 8).
 */
export const FILES_BUCKET = "publication-files";

/**
 * Private bucket of `application-cvs` (M8-03, DECISIONS §2.27; Owner answer
 * 14), created by the Owner: not public, 2 MB limit, application/pdf only.
 * Staff open a CV only through the adapter's signed 302 (Admin read access).
 */
export const APPLICATIONS_BUCKET = "applications";

/**
 * Public bucket of the `media` collection (covers) since M4 PR-2 (DECISIONS
 * §2.23 decision 12), created by the Owner: public, 5 MB limit (a cover
 * upload through a Vercel function stops at 4.5 MB), image/png, image/jpeg
 * and image/webp only, no prefix. It replaces the spike bucket
 * `spike-m2-public` with prefix `spike-m2` (§2.14 decision 5).
 */
export const MEDIA_BUCKET = "media";

/**
 * Public URL of a cover in MEDIA_BUCKET (the adapter's generateFileURL).
 * Rows written before M4 PR-2 keep their stored prefix (`spike-m2`); they
 * are test data that the pre-go-live cleanup deletes.
 */
export function mediaFileUrl(appSupabaseUrl: string, filename: string, prefix?: string | null): string {
  const base = appSupabaseUrl.replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${MEDIA_BUCKET}/${prefix ? `${prefix}/` : ""}${encodeURIComponent(filename)}`;
}

/**
 * Folder of the `toolkit-files` objects in FILES_BUCKET (M3-13, DECISIONS
 * §2.16 decision 9). It becomes the column default of `toolkit_files.prefix`
 * in the M3-13 migration, so a rename needs a new migration.
 */
export const TOOLKIT_FILES_PREFIX = "toolkits";

/**
 * TTL of a signed download URL (item 2): an unpublish or an access change
 * takes effect for new downloads at once, and within 60 s for a URL
 * already handed out.
 */
export const SIGNED_DOWNLOAD_TTL_SECONDS = 60;

/**
 * S3 client config for every bucket of the APP project (the S3 keys cover
 * every bucket, SPIKE-003 §8).
 */
export function storageClientConfig(cms: CmsEnv): S3ClientConfig {
  const ref = new URL(cms.APP_SUPABASE_URL.replace(/\/+$/, "")).hostname.split(".")[0];
  return {
    endpoint: `https://${ref}.storage.supabase.co/storage/v1/s3`,
    // DECISIONS §2.2 (mahira.id region); this project is production since M4
    // (DECISIONS §2.22 decisions 3 and 4).
    region: "eu-central-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: cms.APP_SUPABASE_S3_ACCESS_KEY_ID,
      secretAccessKey: cms.APP_SUPABASE_S3_SECRET_ACCESS_KEY,
    },
  };
}
