"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import { stripEventUrl } from "@/lib/analytics/strip-url";

/**
 * Vercel Web Analytics and Speed Insights (M4-01/M4-02, DECISIONS §2.22
 * decision 8). Rendered at the end of `<body>` in the two public root
 * layouts only (`app/(site)/layout.tsx`, `app/[locale]/layout.tsx`), never
 * in `/admin` (`app/(payload)/`) and not in `app/global-not-found.tsx`.
 * Both components need no env var; they send data only on Vercel with the
 * dashboard switches on (ENVIRONMENTS §3.1). `beforeSend` removes the query
 * string and the fragment of every event URL, because
 * `/{locale}/auth/confirm?token_hash=…` carries a token. The two packages
 * wrap their router hooks in `<Suspense>` themselves.
 */
export function VercelObservability() {
  return (
    <>
      <Analytics beforeSend={stripEventUrl} />
      <SpeedInsights beforeSend={stripEventUrl} />
    </>
  );
}
