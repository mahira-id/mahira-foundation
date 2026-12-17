import { SiteHeaderBar, type SiteHeaderProps } from "@/components/site/site-header-bar";

export type { SiteHeaderProps } from "@/components/site/site-header-bar";

/**
 * The one site header of `/`, `/en` and every `/{locale}/…` page (Owner
 * 2026-12-17 requests 3 to 5; it replaced the separate homepage and locale
 * headers). The markup and the mobile menu are in components/site/header.tsx,
 * the menu data in components/site/site-header-bar.tsx.
 *
 * Since the Owner's 2026-12-17 follow-up "Tentang" / "About" is a permanent
 * item while the CMS is on (lib/site/navigation.ts), so the header reads no
 * CMS data and renders complete in the static shell; before, a streamed
 * request-time About read made the item appear only after the page had
 * loaded.
 */
export function SiteHeader(props: SiteHeaderProps) {
  return <SiteHeaderBar {...props} />;
}
