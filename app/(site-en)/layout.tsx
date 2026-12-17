import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { THEME_COLOR } from "@/lib/design/tokens";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { HOME_TEXT, OG_LOCALE, SITE_URL } from "@/lib/seo/site";
import { VercelObservability } from "@/components/site/vercel-observability";
import "../globals.css";

/**
 * Root layout of the English homepage `/en` (Owner 2026-12-17 request 5),
 * the English twin of app/(site)/layout.tsx: `<html lang="en">`, the
 * English skip link and the English default title and description. A root
 * layout of its own because app/(site)/layout.tsx declares `lang="id"` and
 * the `[locale]` tree has no page at `/{locale}` (bare `/id` stays 404,
 * DEC-005). Moving between `/en` and `/en/…` is a full page load, like `/`
 * and `/id/…` (different root layouts).
 */

const hankenGrotesk = Hanken_Grotesk({
  variable: "--font-hanken-grotesk",
  subsets: ["latin"],
  display: "swap",
});

const { title, description } = HOME_TEXT.en;

export const metadata: Metadata = {
  // M3-07 (DEC-021): every relative metadata URL resolves on https://mahira.id, also on Preview.
  metadataBase: new URL(SITE_URL),
  title: {
    default: title,
    template: "%s — Mahira Indonesia Development",
  },
  description,
  applicationName: "Mahira Indonesia Development",
  keywords: [
    "Mahira Indonesia Development",
    "Indonesia research",
    "public policy",
    "research publications",
    "learning hub",
    "Indonesian development",
  ],
  authors: [{ name: "Mahira Indonesia Development" }],
  creator: "Mahira Indonesia Development",
  openGraph: {
    type: "website",
    locale: OG_LOCALE.en,
    siteName: "Mahira Indonesia Development",
    title,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  colorScheme: "light",
};

export default function EnglishRootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${hankenGrotesk.variable} h-full antialiased`}>
      <body className="min-h-full bg-white font-sans text-ink">
        <a href="#main" className="skip-link">
          {getDictionary("en").skipLink}
        </a>
        {children}
        <VercelObservability />
      </body>
    </html>
  );
}
