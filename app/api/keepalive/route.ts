import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { sql, type PostgresAdapter } from "@payloadcms/db-postgres";
import config from "@payload-config";
import { getPayload } from "payload";

import {
  closedResponse,
  isAuthorizedCron,
  keepaliveLogLine,
  keepaliveResponse,
  runKeepalive,
  unauthorizedResponse,
} from "@/lib/ops/keepalive";
import { isCmsEnabled, readCmsEnv } from "@/payload/env";
import { FILES_BUCKET, storageClientConfig } from "@/payload/storage";

/**
 * Keep-alive (M4-04, DECISIONS §2.23 decision 13; Owner answer 2, DECISIONS
 * §2.24), called once a day by the Vercel Cron in vercel.json. Vercel sends
 * `Authorization: Bearer <CRON_SECRET>` when the Production env var
 * CRON_SECRET is set.
 *
 * - The header is read first, so the handler is never prerendered (Cache
 *   Components) and always runs at request time.
 * - CMS off: the closed 404 (proxy.ts answers it first for `/api/*`).
 * - No or a wrong secret, or CRON_SECRET unset: 401, nothing else runs.
 * - Otherwise `SELECT 1` on the CMS database and `ListObjectsV2` with
 *   `MaxKeys: 1` on the private bucket `publication-files` of the APP
 *   project (a few hundred bytes; the object name is not returned): 200
 *   `{db:"ok",storage:"ok"}`, or 503 with the state of each part. One
 *   `keepalive` log line with the states and error names only.
 * `Cache-Control: no-store` and `X-Robots-Tag: noindex` on every answer.
 * This static route wins over Payload's `/api/[...slug]`.
 */
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!isCmsEnabled()) return closedResponse();
  if (!isAuthorizedCron(authorization, process.env.CRON_SECRET)) return unauthorizedResponse();
  const cms = readCmsEnv();
  if (!cms) return closedResponse();
  const result = await runKeepalive({
    query: async () => {
      const payload = await getPayload({ config });
      await (payload.db as unknown as PostgresAdapter).drizzle.execute(sql`SELECT 1`);
    },
    listObjects: async () => {
      const client = new S3Client(storageClientConfig(cms));
      try {
        await client.send(new ListObjectsV2Command({ Bucket: FILES_BUCKET, MaxKeys: 1 }));
      } finally {
        client.destroy();
      }
    },
  });
  console.info(keepaliveLogLine(result));
  return keepaliveResponse(result);
}
