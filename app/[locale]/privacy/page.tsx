import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LocaleHeader } from "@/components/site/locale-header";
import { isLocale, otherLocale } from "@/lib/i18n/locales";
import { getPrivacyContent, privacyPath } from "@/lib/privacy/privacy-content";
import { privacyMetadata } from "@/lib/seo/metadata";

/**
 * `/{locale}/privacy`: the privacy policy, final for the MVP (DEC-020
 * Accepted for MVP, DECISIONS §2.29), static text in ID and EN
 * (lib/privacy/privacy-content.ts). Not behind the CMS or accounts gate: it
 * is live in every mode. Indexable with a self canonical and hreflang, and
 * listed in the sitemap (§2.29 item 2). No CMS read, no cookie, no session
 * read.
 */
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return privacyMetadata(locale, getPrivacyContent(locale));
}

export default async function PrivacyPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const content = getPrivacyContent(locale);

  return (
    <>
      <LocaleHeader locale={locale} switcher={{ href: privacyPath(otherLocale(locale)), unavailable: false }} />
      <main className="container-editorial py-16" data-privacy-page id="main">
        <div className="max-w-3xl">
          <h1 className="text-4xl font-bold tracking-tight text-ink">{content.title}</h1>
          <p className="mt-3 text-sm text-muted" data-privacy-updated>
            {content.updated}
          </p>
          <p className="mt-4 text-lg leading-relaxed text-muted">{content.intro}</p>
          {content.sections.map((section) => (
            <section aria-labelledby={`privacy-${section.id}`} className="mt-8 border-t border-line pt-8" data-privacy-section={section.id} key={section.id}>
              <h2 className="text-2xl font-bold tracking-[-0.01em] text-ink" id={`privacy-${section.id}`}>
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph, index) => (
                <p className="mt-4 text-base leading-relaxed text-ink-soft" key={index}>
                  {paragraph}
                </p>
              ))}
              {section.items ? (
                <ul className="mt-6 space-y-5">
                  {section.items.map((item) => (
                    <li key={item.title}>
                      <p className="text-base font-bold text-ink">{item.title}</p>
                      <p className="mt-1 text-base leading-relaxed text-ink-soft">{item.text}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
