import path from "node:path";
import { fileURLToPath } from "node:url";
import { withPayload } from "@payloadcms/next/withPayload";
import type { NextConfig } from "next";
import { HTML_LIMITED_BOTS } from "./lib/seo/html-limited-bots";

const dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Security headers on every path (M4-02 security review; Owner answer 9 to
 * the M4 PR-1 plan: these headers, no full Content-Security-Policy yet).
 * Framing is denied everywhere (`X-Frame-Options` for old browsers,
 * `frame-ancestors` for current ones): Payload 3.93.0 frames the app only in
 * Live Preview, which payload/ does not configure, and the staff preview
 * opens in a new tab. If a same-origin frame is ever needed, switch to
 * `SAMEORIGIN` / `'self'`. The YouTube player frame is the site framing
 * youtube-nocookie.com, which these headers do not restrict; the
 * Permissions-Policy below leaves its autoplay, fullscreen and
 * picture-in-picture alone. `strict-origin-when-cross-origin` sends other
 * sites the origin only (YouTube's embed needs it), never a path or query.
 * Upgrade review item (DEC-006, ENVIRONMENTS §3.1).
 */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  /* config options here */
  // M4-02 security review: no `X-Powered-By` (withPayload adds
  // "Next.js, Payload" unless this is false; it names the stack and serves
  // no visitor).
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  experimental: {
    agentFeedback: true,
    // M3-07 item 9 (DECISIONS §2.13): app/global-not-found.tsx answers URLs
    // that match no route (two root layouts, so no app/not-found.tsx).
    globalNotFound: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // M3-07 item 8 (DECISIONS §2.13): crawlers on this list (Next's default
  // list + Googlebot) get the blocking render, so an unknown publication
  // slug answers a real 404 and an old slug a real 308 instead of HTTP 200
  // with the static shell. Re-check on every Next upgrade (DEC-006).
  htmlLimitedBots: HTML_LIMITED_BOTS,
  // One copy of `payload` for pages, /admin and the REST routes. withPayload
  // externalizes it only in dev; bundled, the RSC and route layers each get a
  // copy while getPayload shares one global instance, so a page-first init
  // breaks `instanceof ValidationError` in REST error formatting and drops
  // errors[0].data (TEST-PLAN §12.5). Re-check on every Payload upgrade (DEC-006).
  serverExternalPackages: ["payload"],
  turbopack: {
    root: path.resolve(dirname),
    rules: {
      // Tailwind only processes project CSS; Payload's CSS in node_modules is "foreign".
      "*.css": {
        condition: { not: "foreign" },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
