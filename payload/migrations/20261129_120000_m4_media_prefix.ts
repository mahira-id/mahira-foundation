import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import { enableRlsOnPayloadTables } from '../db/enable-rls'

// M4 PR-2 (DECISIONS §2.23 decision 12): covers move from the spike bucket
// `spike-m2-public` with prefix `spike-m2` to the public bucket `media`
// without a prefix. The storage plugin's `prefix` field now defaults to ''
// (plugin-cloud-storage 3.93.0 getFields), so only the column default
// changes. Existing rows keep their stored prefix; they are test data and the
// pre-go-live cleanup deletes them. Written by hand in the form
// `payload migrate:create` gives this change; the snapshot JSON is the
// previous one with this default.
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "media" ALTER COLUMN "prefix" SET DEFAULT '';`)
  await enableRlsOnPayloadTables({ db, payload, req })
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "media" ALTER COLUMN "prefix" SET DEFAULT 'spike-m2';`)
}
