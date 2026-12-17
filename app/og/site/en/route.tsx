import { siteImageResponse } from "@/lib/seo/og-image";
/**
 * Open Graph image of the English homepage `/en` (Owner 2026-12-17 request
 * 5): the English hero strap and headline of lib/landing-content.ts, static
 * copy only, so it is prerendered at build time, with the CMS on or off.
 */
export async function GET() {
  return siteImageResponse("en");
}
