import type { Metadata } from "next";
import { Homepage } from "@/components/home/homepage";
import { homeMetadata } from "@/lib/seo/metadata";

/**
 * M3-07 (DEC-021): canonical `/`, Open Graph + Twitter with the generated
 * site image; hreflang `/` (id) ↔ `/en` (en), x-default `/` (Owner
 * 2026-12-17 request 5).
 */
export const metadata: Metadata = homeMetadata("id");

/**
 * Homepage `/` (M3-04, DECISIONS §2.7), in Indonesian. The sections are in
 * components/home/homepage.tsx, shared with the English homepage `/en`.
 */
export default function Home() {
  return <Homepage locale="id" />;
}
