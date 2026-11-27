import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LocaleHeader } from "@/components/site/locale-header";
import { isLocale, otherLocale } from "@/lib/i18n/locales";
import { getPrivacyContent, privacyPath } from "@/lib/privacy/privacy-content";

/**
 * `/{locale}/privacy` (M4-02, DECISIONS §2.22 decision 9): the draft privacy
 * page, static text in ID and EN (lib/privacy/privacy-content.ts). Not
 * behind the CMS or accounts gate: it is live in Production after the merge.
 * Labelled as a draft legal review has not approved, so it is `noindex` and
 * not in the sitemap until the Owner records the approval (Owner answer 1 to
 * the PR-1 plan). No CMS read, no cookie, no session read.
 */
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const content = getPrivacyContent(locale);
  return { title: content.title, description: content.description, robots: { index: false, follow: true } };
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
          <p className="inline-block border border-ink px-3 py-2 text-sm font-bold text-ink" data-privacy-draft>
            {content.draftLabel}
          </p>
          <h1 className="mt-6 text-4xl font-bold tracking-tight text-ink">{content.title}</h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{content.intro}</p>
          {content.sections.map((section) => (
            <section aria-labelledby={`privacy-${section.id}`} className="mt-12 border-t border-line pt-8" data-privacy-section={section.id} key={section.id}>
              <h2 className="text-2xl font-bold tracking-[-0.01em] text-ink" id={`privacy-${section.id}`}>
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph, index) => (
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-soft" key={index}>
                  {paragraph}
                </p>
              ))}
              {section.items ? (
                <ul className="mt-6 divide-y divide-line border-y border-line">
                  {section.items.map((item) => (
                    <li className="py-4" key={item.title}>
                      <p className="text-base font-bold text-ink">{item.title}</p>
                      <p className="mt-1 max-w-2xl text-base leading-relaxed text-ink-soft">{item.text}</p>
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
