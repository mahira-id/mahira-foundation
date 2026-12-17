import type { Metadata } from "next";
import { Homepage } from "@/components/home/homepage";
import { homeMetadata } from "@/lib/seo/metadata";

/** Canonical `/en`, hreflang `/` (id) ↔ `/en` (en), x-default `/`, Open Graph `en_GB` with the site image. */
export const metadata: Metadata = homeMetadata("en");

/**
 * English homepage `/en` (Owner 2026-12-17 request 5; the 2026-12-16
 * English-homepage answers). The same sections as `/`
 * (components/home/homepage.tsx), with English copy and the English CMS
 * content. Its own root layout (app/(site-en)/layout.tsx) gives
 * `<html lang="en">`; the `[locale]` tree has no page at `/{locale}`, so
 * bare `/id` stays 404 (DEC-005). proxy.ts does not match `/en` (its
 * matcher lists `/en/<section>/…` only), so the page answers 200 with the
 * CMS off too and then degrades like `/`: static copy, the empty notice and
 * skeleton cards.
 */
export default function EnglishHome() {
  return <Homepage locale="en" />;
}
