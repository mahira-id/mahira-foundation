/**
 * Payload `csrf` allow-list (M4 PR-2, SECURITY-REVIEW-M4 §5 O1; Owner
 * answer A, DECISIONS §2.24): the origins whose requests may carry the staff
 * cookie `payload-token`.
 *
 * - Always `https://mahira.id`.
 * - Vercel Preview (`VERCEL_ENV=preview`): also the deployment and branch
 *   origins from the Vercel system variables `VERCEL_URL` and
 *   `VERCEL_BRANCH_URL` (host names without a scheme), when set.
 * - Local runs (`VERCEL_ENV` unset): also `http://localhost` on the dev
 *   server (3000), the integration server (3100) and the E2E server (3200).
 *   The second integration servers on 3101 (HP8, HP9, DT10) send no staff
 *   cookie.
 * - Vercel Production: `https://mahira.id` only, so `/admin` works through
 *   that origin and not through a `*.vercel.app` alias.
 *
 * Effect in Payload 3.93.0 (`auth/extractJWT.js`): with a non-empty list the
 * cookie is used only when the request's `Origin` is listed, or, without an
 * `Origin`, when `Sec-Fetch-Site` is `same-origin`, `same-site` or `none`.
 * A cross-site request (another site's link or form, or a client that sends
 * neither header) is treated as anonymous. The `Authorization: JWT` header is
 * not affected. Upgrade review item (DEC-006, ENVIRONMENTS §3.1).
 *
 * This module imports nothing so the unit tests can call it without the CMS env.
 */
export const PRODUCTION_ORIGIN = "https://mahira.id";
export const LOCAL_PORTS = [3000, 3100, 3200] as const;

/** A bare host name as Vercel sets it (no scheme, path, port or credentials). */
const HOST_NAME = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

type Env = Record<string, string | undefined>;

export function csrfOrigins(env: Env): string[] {
  const origins = [PRODUCTION_ORIGIN];
  const vercelEnv = env.VERCEL_ENV ?? "";
  if (vercelEnv === "preview") {
    for (const name of ["VERCEL_URL", "VERCEL_BRANCH_URL"]) {
      const host = env[name] ?? "";
      if (HOST_NAME.test(host)) origins.push(`https://${host.toLowerCase()}`);
    }
  } else if (vercelEnv === "") {
    for (const port of LOCAL_PORTS) origins.push(`http://localhost:${port}`);
  }
  return [...new Set(origins)];
}
