import { siteImageResponse } from "@/lib/seo/og-image";
/**
 * Open Graph image of the homepage `/` (M3-07, DEC-021): static approved copy
 * only (the hero strap and headline of lib/landing-content.ts), so it is
 * prerendered at build time, with the CMS on or off. `/en` has its own image
 * at `/og/site/en`.
 */
export async function GET() {
  return siteImageResponse("id");
}
