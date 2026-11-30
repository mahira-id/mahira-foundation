import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { SanitizedConfig } from "payload";

import { Media } from "../../payload/collections/Media";
import { MEDIA_BUCKET, mediaFileUrl } from "../../payload/storage";

/**
 * Cover collection `media` (M4 PR-2): images only (SECURITY-REVIEW-M4 §5 O7,
 * DECISIONS §2.23 item 3) in the public bucket `media` without a prefix
 * (§2.23 decision 12; migration 20261129_120000_m4_media_prefix). Dummy
 * CMS env; nothing connects.
 */
describe("payload/collections/Media.ts and the media bucket (M4 PR-2)", () => {
  test("MDU1 media accepts PNG, JPEG and WebP only: no application/pdf", () => {
    assert.deepEqual(Media.upload && typeof Media.upload === "object" ? Media.upload.mimeTypes : null, ["image/png", "image/jpeg", "image/webp"]);
  });

  test("MDU2 cover URL …/storage/v1/object/public/media/<encoded name>; the config's prefix default is '' (no spike-m2)", async () => {
    assert.equal(MEDIA_BUCKET, "media");
    assert.equal(
      mediaFileUrl("https://ref.supabase.co/", "Sampul laporan 2026.png", ""),
      "https://ref.supabase.co/storage/v1/object/public/media/Sampul%20laporan%202026.png",
    );
    assert.equal(mediaFileUrl("https://ref.supabase.co", "a.png", null), "https://ref.supabase.co/storage/v1/object/public/media/a.png");
    assert.equal(mediaFileUrl("https://ref.supabase.co", "a.png", "spike-m2"), "https://ref.supabase.co/storage/v1/object/public/media/spike-m2/a.png", "an old row keeps its stored prefix");
    delete process.env.VERCEL_ENV;
    Object.assign(process.env, {
      PAYLOAD_SECRET: "unit-test-dummy-secret-1234",
      CMS_SUPABASE_DATABASE_URI: "postgresql://unit:unit@127.0.0.1:1/postgres",
      APP_SUPABASE_URL: "https://example.invalid",
      APP_SUPABASE_S3_ACCESS_KEY_ID: "unit-test-dummy",
      APP_SUPABASE_S3_SECRET_ACCESS_KEY: "unit-test-dummy",
      NODE_ENV: "production",
      DISABLE_PAYLOAD_HMR: "true",
    });
    const config: SanitizedConfig = await (await import("@payload-config")).default;
    const media = config.collections.find((collection) => collection.slug === "media");
    const prefix = media?.fields.find((field) => "name" in field && field.name === "prefix") as { defaultValue?: unknown } | undefined;
    assert.ok(prefix, "the storage plugin adds the prefix field");
    assert.equal(prefix.defaultValue, "", "prefix default");
    assert.deepEqual(media?.upload && typeof media.upload === "object" ? media.upload.mimeTypes : null, ["image/png", "image/jpeg", "image/webp"]);
  });
});
