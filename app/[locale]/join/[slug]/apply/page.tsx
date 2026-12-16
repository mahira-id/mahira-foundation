import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MahiraMark } from "@/components/brand/mahira";
import { Paragraphs, Section } from "@/components/content/structured-sections";
import { ApplicationForm } from "@/components/join/application-form";
import { ApplicationClosed, ApplicationInvalid, ApplicationSaveError, ApplicationSent } from "@/components/join/application-status";
import { AboutNavLink } from "@/components/site/header-about-link";
import { LocaleHeader } from "@/components/site/locale-header";
import { getApplicationsOpen, getOpportunity, JoinReadError, type OpportunityResult } from "@/lib/cms/public-content";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { isLocale, otherLocale, type Locale } from "@/lib/i18n/locales";
import { readInvalidFields } from "@/lib/join/application-input";
import { applyPath, joinPath, readApplyStatus } from "@/lib/join/opportunity-view";
import { NOINDEX_FOLLOW } from "@/lib/seo/metadata";
import { isCmsEnabled } from "@/payload/env";
import { SLUG_PATTERN } from "@/payload/fields/slug";
/**
 * Apply page `/{locale}/join/{slug}/apply` (M8-03, DECISIONS §2.27 request
 * 3; answers 13, 16, 18-20): the position (title, place, summary, sections),
 * then by state:
 * - `?status=sent` (the endpoint's answer, also for a filled honeypot): the
 *   on-screen confirmation, no form (no email is sent);
 * - the CMS switch "Form lamaran dibuka" is off (the default, and always in
 *   Production until the Owner opens it, M8-04): "Pendaftaran belum dibuka.", no
 *   form;
 * - otherwise the form, with the error summary of `?status=invalid&fields=`
 *   (known keys only, never echoed input) or the save-failed alert of
 *   `?status=error`.
 * Only a position visible in this locale has a page; everything else is
 * notFound(). The page is `noindex` and outside the sitemap. With the CMS
 * off proxy.ts answers 404 first. Same HTTP contract as the events page:
 * 200 + noindex + app/[locale]/not-found.tsx for not-found, the error state
 * (200 + noindex) for a failed read. `instant = false`; read at request time,
 * so a publish, an unpublish or the switch shows on the next request.
 */
export const instant = false;
type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
/** Yesterday (UTC): the earliest start date the server accepts (lib/join/application-input.ts isAvailableFrom). */
function earliestStartDate(): string {
  return new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
}
/** The cached read, with a failed read as "error" (any other error is rethrown, e.g. Next's own). */
async function readOpportunity(locale: Locale, slug: string): Promise<OpportunityResult | null | "error"> {
  try {
    return await getOpportunity(locale, slug);
  } catch (error) {
    if (error instanceof JoinReadError) return "error";
    throw error;
  }
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !SLUG_PATTERN.test(slug) || !isCmsEnabled()) return {};
  await connection();
  const result = await readOpportunity(locale, slug);
  if (result === "error" || !result) return { robots: NOINDEX_FOLLOW };
  return { title: result.opportunity.title, description: result.opportunity.summary || undefined, robots: NOINDEX_FOLLOW };
}
export default async function ApplyPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !SLUG_PATTERN.test(slug) || !isCmsEnabled()) notFound();
  // Request-time data: keeps the CMS query out of the build prerender.
  await connection();
  const result = await readOpportunity(locale, slug);
  const dictionary = getDictionary(locale);
  if (result === "error") {
    return (
      <>
        <LocaleHeader aboutLink={<AboutNavLink locale={locale} />} locale={locale} />
        <main className="container-editorial py-16" data-join-error-state id="main">
          <h1 className="text-3xl font-bold tracking-tight text-ink">{dictionary.join.errorTitle}</h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{dictionary.detail.errorBody}</p>
          <div className="mt-8">
            {/* A plain link: a full page load is the reload, with or without JavaScript. */}
            <a className="btn btn-primary" href={applyPath(locale, slug)}>
              {dictionary.detail.reload}
            </a>
          </div>
        </main>
      </>
    );
  }
  if (!result) notFound();
  const { opportunity } = result;
  const query = await searchParams;
  const status = readApplyStatus(query.status);
  const open = await getApplicationsOpen();
  const counterpart = result.alternates[otherLocale(locale)];
  // Without a counterpart the switcher goes to the other index and says the position is not available there.
  const switcher = counterpart ? { href: counterpart, unavailable: false } : { href: joinPath(otherLocale(locale)), unavailable: true };
  const labels = dictionary.join;
  const minDate = earliestStartDate();
  return (
    <>
      <LocaleHeader aboutLink={<AboutNavLink locale={locale} />} locale={locale} switcher={switcher} />
      <main data-join-apply-page id="main">
        <header className="on-dark relative overflow-hidden bg-brand-500 text-white" data-join-hero>
          <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-80" />
          <MahiraMark
            aria-hidden="true"
            className="pointer-events-none absolute -right-48 top-1/2 hidden h-[36rem] w-auto -translate-y-1/2 text-white/[0.045] lg:block"
          />
          <div className="container-editorial relative pt-14 pb-16 sm:pt-16 sm:pb-20 lg:pt-24 lg:pb-28">
            <p className="eyebrow text-white">
              <Link className="underline-offset-4 hover:underline" href={joinPath(locale)}>
                {labels.backToIndex}
              </Link>
            </p>
            <h1 className="mt-6 max-w-4xl text-[clamp(2.25rem,5.4vw,4.75rem)] font-extrabold leading-[1] tracking-[-0.04em] text-balance">
              {opportunity.title}
            </h1>
            {opportunity.location ? (
              <dl className="mt-8 max-w-2xl text-base text-white sm:text-lg">
                <dt className="eyebrow text-white">{labels.location}</dt>
                <dd className="mt-2 font-semibold" data-join-location>
                  {opportunity.location}
                </dd>
              </dl>
            ) : null}
          </div>
          <div className="relative h-1 bg-brand-700">
            <span className="absolute inset-y-0 left-0 w-24 bg-orange" />
          </div>
        </header>
        <section className="section-space bg-white" data-join-intro>
          <div className="container-editorial">
            <Paragraphs className="max-w-2xl space-y-5 text-lg leading-relaxed text-ink-soft" items={opportunity.intro} />
          </div>
        </section>
        {opportunity.sections.map((section, index) => (
          <Section index={index + 1} key={index} marker="join" section={section} />
        ))}
        <section aria-labelledby="join-form-heading" className="section-space bg-white" data-join-form-section id="apply">
          <div className="container-editorial">
            <h2 className="text-3xl font-bold tracking-tight text-ink" id="join-form-heading">
              {labels.form.heading}
            </h2>
            <div className="mt-8">
              {status === "sent" ? (
                <ApplicationSent locale={locale} />
              ) : !open ? (
                <ApplicationClosed locale={locale} />
              ) : (
                <>
                  <p className="mb-8 max-w-2xl text-base leading-relaxed text-ink-soft">{labels.form.intro}</p>
                  {status === "error" ? <ApplicationSaveError locale={locale} /> : null}
                  {status === "invalid" ? <ApplicationInvalid fields={readInvalidFields(query.fields)} locale={locale} /> : null}
                  <ApplicationForm
                    invalidFields={status === "invalid" ? readInvalidFields(query.fields) : []}
                    locale={locale}
                    minDate={minDate}
                    opportunityId={opportunity.id}
                  />
                </>
              )}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
