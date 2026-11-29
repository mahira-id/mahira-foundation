import assert from "node:assert/strict";
import { describe, test } from "node:test";

import nextConfig from "../../next.config";

/**
 * Security headers (M4-02 security review; Owner answer 9 to the M4 PR-1
 * plan): next.config.ts sends five headers on every path and no
 * `X-Powered-By`. Read from the exported config, so withPayload's wrapper
 * (which appends its own `/:path*` entry) is part of what is checked. Over
 * HTTP the headers are G13 in tests/build/env-gate-http.test.ts.
 */
const EXPECTED = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

describe("next.config.ts security headers (M4-02)", () => {
  test("SH1 every path (/:path*) gets the five headers with these values, each once; no full CSP beyond frame-ancestors", async () => {
    assert.equal(typeof nextConfig.headers, "function", "headers() configured");
    const rules = (await nextConfig.headers?.()) as HeaderRule[];
    const all = rules.filter((rule) => rule.source === "/:path*").flatMap((rule) => rule.headers);
    for (const [key, value] of Object.entries(EXPECTED)) {
      const matches = all.filter((header) => header.key.toLowerCase() === key.toLowerCase());
      assert.equal(matches.length, 1, `${key}: once on /:path*`);
      assert.equal(matches[0]?.value, value, `${key} value`);
    }
    for (const rule of rules) {
      for (const header of rule.headers) {
        if (header.key.toLowerCase() !== "content-security-policy") continue;
        assert.equal(header.value, EXPECTED["Content-Security-Policy"], `${rule.source}: CSP is frame-ancestors only`);
      }
    }
  });

  test("SH2 no X-Powered-By: poweredByHeader is false and no rule adds the header (withPayload adds it otherwise)", async () => {
    assert.equal(nextConfig.poweredByHeader, false);
    const rules = (await nextConfig.headers?.()) as HeaderRule[];
    const keys = rules.flatMap((rule) => rule.headers.map((header) => header.key.toLowerCase()));
    assert.equal(keys.includes("x-powered-by"), false, "an X-Powered-By rule");
  });
});
