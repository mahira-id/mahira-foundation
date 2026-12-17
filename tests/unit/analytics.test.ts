import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";

import { stripEventUrl, stripUrl } from "../../lib/analytics/strip-url";

/**
 * Vercel Web Analytics + Speed Insights (M4-01/M4-02, DECISIONS §2.22
 * decision 8): no query string or fragment ever leaves the site, the
 * components sit in the two public root layouts only, never in /admin.
 */
const ROOT = path.resolve(import.meta.dirname, "..", "..");

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

function filesUnder(directory: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(directory)) {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) out.push(...filesUnder(full));
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

describe("analytics (M4-01/M4-02 decision 8)", () => {
  test("ANU1 stripUrl removes the query string and the fragment, also for the auth confirm token URL", () => {
    assert.equal(stripUrl("https://mahira.id/id/auth/confirm?token_hash=abc&type=signup"), "https://mahira.id/id/auth/confirm");
    assert.equal(stripUrl("/id/auth/confirm?token_hash=x&type=y"), "/id/auth/confirm");
    assert.equal(stripUrl("https://mahira.id/id/publications?q=zelvo&page=2#hasil"), "https://mahira.id/id/publications");
    assert.equal(stripUrl("https://mahira.id/id/login#next=%2Fid"), "https://mahira.id/id/login");
    assert.equal(stripUrl("https://mahira.id/id/privacy"), "https://mahira.id/id/privacy");
    assert.equal(stripUrl("https://mahira.id/"), "https://mahira.id/");
    assert.equal(stripUrl("https://mahira.id?x=1"), "https://mahira.id");
    assert.equal(stripUrl(""), "");
    for (const input of ["?a=1", "#a", "/x?a=1#b", "/x#b?a=1", "http://[::1"]) {
      assert.equal(/[?#]/.test(stripUrl(input)), false, input);
    }
  });

  test("ANU2 stripEventUrl keeps the other fields of an event", () => {
    const event = { type: "pageview" as const, url: "https://mahira.id/en/account?token=secret", route: "/[locale]/account" };
    assert.deepEqual(stripEventUrl(event), { type: "pageview", url: "https://mahira.id/en/account", route: "/[locale]/account" });
    assert.equal(event.url.includes("?"), true, "the input is not changed");
  });

  test("ANU3 the public root layouts (/, /en since 2026-12-17, /{locale}) render the observability component; nothing under app/(payload) or global-not-found imports @vercel/", () => {
    for (const layout of ["app/(site)/layout.tsx", "app/(site-en)/layout.tsx", "app/[locale]/layout.tsx"]) {
      const text = read(layout);
      assert.match(text, /<VercelObservability \/>/, `${layout}: component rendered`);
      assert.match(text, /@\/components\/site\/vercel-observability/, `${layout}: import`);
    }
    for (const file of filesUnder(path.join(ROOT, "app", "(payload)"))) {
      assert.equal(/@vercel\/|vercel-observability/.test(readFileSync(file, "utf8")), false, `${path.relative(ROOT, file)} must not load analytics`);
    }
    assert.equal(/@vercel\/|vercel-observability/.test(read("app/global-not-found.tsx")), false, "global-not-found.tsx");
  });

  test("ANU4 the client component passes stripEventUrl as beforeSend to both packages", () => {
    const text = read("components/site/vercel-observability.tsx");
    assert.match(text, /^"use client";/);
    assert.match(text, /<Analytics beforeSend=\{stripEventUrl\} \/>/);
    assert.match(text, /<SpeedInsights beforeSend=\{stripEventUrl\} \/>/);
    assert.match(text, /@vercel\/analytics\/next/);
    assert.match(text, /@vercel\/speed-insights\/next/);
  });
});
