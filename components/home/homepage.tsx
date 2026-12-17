import { connection } from "next/server";
import { Suspense } from "react";
import { MahiraMark } from "@/components/brand/mahira";
import { HeroCover } from "@/components/home/hero-cover";
import { HomeAboutLink } from "@/components/home/home-about-link";
import { HomePublicationRows } from "@/components/home/home-publication-rows";
import { PublicationTabs } from "@/components/home/publication-tabs";
import { SectionHeader } from "@/components/home/section-header";
import { StartHereCards } from "@/components/home/start-here-cards";
import { HomeFooter } from "@/components/site/home-footer";
import { SiteHeader } from "@/components/site/site-header";
import { ArrowIcon } from "@/components/ui/icons";
import { getHomepageData } from "@/lib/cms/public-content";
import { planHomepage, type HomepagePlan } from "@/lib/home/homepage-view";
import { homePath, otherLocale, type Locale } from "@/lib/i18n/locales";
import { homeCopy } from "@/lib/landing-content";
import { indexHref } from "@/lib/publications/index-params";
import { isCmsEnabled } from "@/payload/env";

/**
 * A homepage: `/` (app/(site)/page.tsx, Indonesian) or `/en`
 * (app/(site-en)/en/page.tsx, English; Owner 2026-12-17 request 5). Both
 * have the same sections (M3-04, DECISIONS §2.7). Hero, About, principles
 * and "Mulai dari sini" / "Start here" are static copy in the page locale
 * (lib/landing-content.ts `homeCopy`); the hero cover and the publication
 * tabs (one per Publication Type, M8-01, §2.27 answer 7) come from the CMS
 * in that locale at request time when it is on (P1 A, P3 A), through
 * lib/cms/public-content.ts (published + public, no fallback locale). The
 * "Bidang kerja" block was removed (Owner 2026-12-17, request 1): topics
 * stay publication metadata. With the CMS off the page is fully static and
 * shows the empty notice. The header and footer menus open pages
 * (SiteHeader, HomeFooter); the language switcher links the other homepage
 * (`/` ↔ `/en`). "Mulai dari sini" shows Learning Hub cards or skeleton
 * cards (answer 8) and is the only Learning Hub block of the page (§2.27
 * answer 3 of 2026-12-16). The section ids stay the same in both locales.
 */
export function Homepage({ locale }: { locale: Locale }) {
  const cmsOn = isCmsEnabled();
  const copy = homeCopy[locale];
  return (
    <>
      <SiteHeader current="home" locale={locale} switcher={{ href: homePath(otherLocale(locale)), unavailable: false }} />
      <main id="main">
        <section
          aria-labelledby="beranda-heading"
          className="on-dark relative overflow-hidden bg-brand-500 text-white"
          id="beranda"
        >
          <div
            aria-hidden="true"
            className="hero-grid pointer-events-none absolute inset-0 opacity-80"
          />
          <MahiraMark
            aria-hidden="true"
            className="pointer-events-none absolute -right-48 top-1/2 hidden h-[42rem] w-auto -translate-y-1/2 text-white/[0.045] lg:block"
          />
          <div className="container-editorial relative grid gap-12 pt-14 pb-16 sm:pt-16 sm:pb-20 lg:grid-cols-12 lg:gap-8 lg:pt-24 lg:pb-28">
            <div className="lg:col-span-7">
              <p className="eyebrow text-white">{copy.hero.eyebrow}</p>
              <h1
                className="mt-6 max-w-[13ch] text-[clamp(3.25rem,7.2vw,6.75rem)] font-extrabold leading-[0.92] tracking-[-0.045em] text-balance"
                id="beranda-heading"
              >
                {copy.hero.title.before}
                <span className="text-silver">{copy.hero.title.highlight}</span>
                {copy.hero.title.after}
              </h1>
              <p className="mt-8 max-w-xl text-base leading-relaxed text-white sm:text-lg">{copy.hero.lead}</p>
              <div className="mt-10 flex flex-wrap gap-3">
                <a className="btn btn-light" href="#publikasi">
                  {copy.hero.exploreCta}
                  <ArrowIcon className="h-3.5 w-3.5" />
                </a>
                <a className="btn btn-ghost-light" href="#tentang">
                  {copy.hero.aboutCta}
                  <ArrowIcon className="h-3.5 w-3.5" />
                </a>
              </div>
              <div className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/25 pt-4 text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-white">
                <span>{copy.hero.strap}</span>
              </div>
            </div>
            {/* Owner 2026-12-17: no publication card below lg (the width where the header switches to its menu button and the hero grid to one column). */}
            <div className="hidden lg:col-span-5 lg:block">
              {cmsOn ? (
                <Suspense fallback={<HeroCover lead={null} locale={locale} />}>
                  <HomeHeroCover locale={locale} />
                </Suspense>
              ) : (
                <HeroCover lead={null} locale={locale} />
              )}
            </div>
          </div>
          <div className="relative h-1 bg-brand-700">
            <span className="absolute inset-y-0 left-0 w-24 bg-orange" />
          </div>
        </section>
        {cmsOn ? (
          <Suspense fallback={<PublicationsLoading locale={locale} />}>
            <HomeCmsSections locale={locale} />
          </Suspense>
        ) : (
          <HomeSections cmsOn={false} locale={locale} plan={planHomepage({ status: "off" })} />
        )}
        <section
          aria-labelledby="tentang-heading"
          className="on-dark relative overflow-hidden bg-ink text-white"
          id="tentang"
        >
          <MahiraMark
            aria-hidden="true"
            className="pointer-events-none absolute -right-32 -bottom-24 h-[30rem] w-auto text-white/[0.04]"
          />
          <div className="container-editorial section-space relative">
            <div>
              <span aria-hidden="true" className="block h-0.5 w-16 bg-orange" />
              <p className="eyebrow mt-6 text-silver">{copy.about.label}</p>
              <h2
                className="mt-4 max-w-4xl text-[clamp(2rem,4.4vw,4rem)] font-bold leading-[1.02] tracking-[-0.04em] text-white"
                id="tentang-heading"
              >
                {copy.about.title}
              </h2>
              <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-14">
                <div>
                  <div className="space-y-5 text-base leading-relaxed text-silver">
                    {copy.about.paragraphs.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                  </div>
                  <a className="btn btn-light mt-8" href="#publikasi">
                    {copy.about.exploreCta}
                    <ArrowIcon className="h-3.5 w-3.5" />
                  </a>
                  {cmsOn ? <HomeAboutLink locale={locale} /> : null}
                </div>
                <div>
                  <h3 className="eyebrow text-silver">{copy.about.principlesTitle}</h3>
                  <ol className="mt-4 border-y border-white/15">
                    {copy.about.principles.map((principle) => (
                      <li
                        className="grid grid-cols-[2rem_1fr] gap-4 border-b border-white/15 py-4 last:border-b-0"
                        key={principle.index}
                      >
                        <span className="pt-1 text-xs font-bold tabular-nums text-orange">
                          {principle.index}
                        </span>
                        <span>
                          <span className="block text-base font-bold text-white">
                            {principle.title}
                          </span>
                          <span className="mt-1 block text-sm leading-relaxed text-silver">
                            {principle.description}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section
          aria-labelledby="bergabung-heading"
          className="bg-silver"
          id="bergabung"
        >
          <div className="container-editorial py-16 md:py-20">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-8">
                <p className="eyebrow text-brand-700">{copy.start.label}</p>
                <h2
                  className="mt-4 max-w-4xl text-[clamp(2rem,4vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.035em] text-ink"
                  id="bergabung-heading"
                >
                  {copy.start.title}
                </h2>
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">{copy.start.lead}</p>
              </div>
              <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
                <a className="btn btn-primary" href="#publikasi">
                  {copy.start.exploreCta}
                  <ArrowIcon className="h-3.5 w-3.5" />
                </a>
                <a className="btn btn-outline-dark" href="#tentang">
                  {copy.start.aboutCta}
                  <ArrowIcon className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
            <StartHereCards locale={locale} />
          </div>
        </section>
      </main>
      <HomeFooter locale={locale} />
    </>
  );
}

async function HomeHeroCover({ locale }: { locale: Locale }) {
  // Request-time data (DECISIONS §2.6 P3 A): keeps the CMS query out of the build prerender.
  await connection();
  return <HeroCover lead={planHomepage(await getHomepageData(locale)).lead} locale={locale} />;
}

async function HomeCmsSections({ locale }: { locale: Locale }) {
  await connection();
  return <HomeSections cmsOn locale={locale} plan={planHomepage(await getHomepageData(locale))} />;
}

function PublicationsHeader({ locale, withIndexLink }: { locale: Locale; withIndexLink: boolean }) {
  const copy = homeCopy[locale].publications;
  return (
    <SectionHeader
      action={
        withIndexLink ? (
          <a
            className="inline-flex min-h-11 items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-700 transition-colors hover:text-brand-900"
            data-home-all-publications
            href={indexHref(locale, {}, 1)}
          >
            {copy.allLink}
            <ArrowIcon className="h-3.5 w-3.5" />
          </a>
        ) : undefined
      }
      description={copy.description}
      id="publikasi-heading"
      label={copy.label}
      title={copy.title}
    />
  );
}

function PublicationsLoading({ locale }: { locale: Locale }) {
  return (
    <section
      aria-labelledby="publikasi-heading"
      className="bg-white pt-20 pb-16 md:pt-28 md:pb-20"
      id="publikasi"
    >
      <div className="container-editorial">
        <PublicationsHeader locale={locale} withIndexLink={false} />
        <div className="mt-10 grid lg:grid-cols-12 lg:gap-8">
          <p className="text-base text-muted lg:col-span-9" role="status">
            {homeCopy[locale].publications.loading}
          </p>
        </div>
      </div>
    </section>
  );
}

function HomeSections({ plan, cmsOn, locale }: { plan: HomepagePlan; cmsOn: boolean; locale: Locale }) {
  const copy = homeCopy[locale].publications;
  return (
    <section
      aria-labelledby="publikasi-heading"
      className="bg-white pt-20 pb-16 md:pt-28 md:pb-20"
      id="publikasi"
    >
      <div className="container-editorial">
        <PublicationsHeader locale={locale} withIndexLink={cmsOn && plan.notice === null} />
        {plan.notice ? (
          <div className="mt-10 grid lg:grid-cols-12 lg:gap-8">
            <p
              className="max-w-2xl text-base leading-relaxed text-muted lg:col-span-9"
              data-home-notice={plan.notice}
            >
              {copy[plan.notice]}
            </p>
          </div>
        ) : plan.tabs.length > 0 ? (
          <PublicationTabs
            label={copy.tabsLabel}
            panels={plan.tabs.map((tab) => (
              <HomePublicationRows key={tab.slug} locale={locale} tab={tab} />
            ))}
            tabs={plan.tabs.map((tab) => ({ key: tab.slug, label: tab.name }))}
          />
        ) : null}
      </div>
    </section>
  );
}
