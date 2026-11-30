import { SUPABASE_ROOT_CA_2021 } from "./supabase-root-ca";

/**
 * TLS options of the CMS database pool (payload/payload.config.ts).
 *
 * - Every host except the loopback interface: TLS verified against the
 *   Supabase Root 2021 CA (M3-00 U1 S1). The URI must not contain
 *   `sslmode`; pg would replace this `ssl` object.
 * - Loopback (`localhost`, `127.0.0.1`, `::1`): no TLS. Only the local test
 *   database of the integration and E2E harness listens there (M4 PR-2,
 *   DECISIONS §2.23 decision 7); the traffic never leaves the machine.
 *
 * An unset or unreadable URI keeps the verified TLS (fail closed).
 */
export const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "::1"] as const;

/** Host of a postgres URI without IPv6 brackets, lower case; null when unreadable. */
export function databaseHost(uri: string | undefined): string | null {
  if (!uri) return null;
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return null;
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") return null;
  return url.hostname.replace(/^\[(.*)\]$/, "$1").toLowerCase();
}

/**
 * True when the URI connects to the loopback interface only: a loopback
 * host and no `host`/`hostaddr` query parameter (pg reads those and would
 * connect elsewhere).
 */
export function isLoopbackDatabase(uri: string | undefined): boolean {
  const host = databaseHost(uri);
  if (host === null || !(LOOPBACK_HOSTS as readonly string[]).includes(host)) return false;
  const params = new URL(uri as string).searchParams;
  return !params.has("host") && !params.has("hostaddr");
}

export function databaseSsl(uri: string | undefined): false | { ca: string } {
  return isLoopbackDatabase(uri) ? false : { ca: SUPABASE_ROOT_CA_2021 };
}
