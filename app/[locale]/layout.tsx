import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { notFound } from "next/navigation";
import { THEME_COLOR } from "@/lib/design/tokens";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { isLocale, LOCALES } from "@/lib/i18n/locales";
import { SITE_URL } from "@/lib/seo/site";
import { LocaleFooter } from "@/components/site/locale-footer";
import { VercelObservability } from "@/components/site/vercel-observability";
import "../globals.css";

/**
 * Root layout of the locale-prefixed pages (DEC-005, ADR-0005; Owner
 * 2026-11-10, P4a B). Only `id` and `en` are valid; anything else is 404.
 * There is no page directly under [locale], so `/id` is 404 too; `/en` is
 * the English homepage of its own root layout, app/(site-en)/ (Owner
 * 2026-12-17 request 5).
 * The body is a column flex container and the footer has `mt-auto`, so the
 * footer sits at the viewport bottom on short pages (Owner, 2026-12-16).
 */

const hankenGrotesk = Hanken_Grotesk({
  variable: "--font-hanken-grotesk",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  // M3-07 (DEC-021): canonical, hreflang and Open Graph URLs resolve on https://mahira.id, also on Preview.
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Mahira Indonesia Development",
    template: "%s — Mahira Indonesia Development",
  },
  applicationName: "Mahira Indonesia Development",
};

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  colorScheme: "light",
};

// Required with Cache Components so the root param is known at build time.
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dictionary = getDictionary(locale);

  return (
    <html lang={locale} className={`${hankenGrotesk.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-white font-sans text-ink">
        <a href="#main" className="skip-link">
          {dictionary.skipLink}
        </a>
        {children}
        <LocaleFooter locale={locale} />
        <VercelObservability />
      </body>
    </html>
  );
}
