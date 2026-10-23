import type { ReactNode } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { toAppLocale } from '@/i18n/locale';
import { site } from '@/config/site';
import { ButtonLink, ExternalButtonLink, buttonClass } from '@/components/button-link';
import { FaqList } from '@/components/faq-list';
import { PopularTools } from '@/components/popular-tools';
import { SectionHeading } from '@/components/section-heading';
import { JsonLd } from '@/components/seo/json-ld';
import { buildSearchIndex, filterTools } from '@/tools/search';
import { countToolsByGroup } from '@/tools/registry';
import {
  ArrowRightIcon,
  DataIcon,
  ImageIcon,
  InfinityIcon,
  LanguageIcon,
  LockIcon,
  PdfIcon,
  ShieldIcon,
  WritingIcon,
} from '@/components/icons';

const groupKeys = ['pdf', 'image', 'write', 'file'] as const;
const promiseKeys = ['free', 'private', 'unlimited', 'bilingual'] as const;
const showcaseKeys = ['editor', 'privacy', 'bengali', 'crossDevice'] as const;
const trustKeys = ['local', 'ai', 'cookies', 'watermark'] as const;
const faqPreviewKeys = ['upload', 'free', 'account', 'ai', 'languages'] as const;

const groupIcons: Record<(typeof groupKeys)[number], ReactNode> = {
  pdf: <PdfIcon className="size-5" />,
  image: <ImageIcon className="size-5" />,
  write: <WritingIcon className="size-5" />,
  file: <DataIcon className="size-5" />,
};

const groupAccents: Record<(typeof groupKeys)[number], string> = {
  pdf: 'bg-sea-100 text-sea-800 dark:bg-sea-950 dark:text-sea-100',
  image: 'bg-marigold-100 text-marigold-800 dark:bg-marigold-800 dark:text-marigold-100',
  write: 'bg-sea-100 text-sea-800 dark:bg-sea-950 dark:text-sea-100',
  file: 'bg-ink-100 text-ink-700 dark:bg-ink-800 dark:text-ink-100',
};

const promiseIcons: Record<(typeof promiseKeys)[number], ReactNode> = {
  free: <InfinityIcon className="size-5" />,
  private: <ShieldIcon className="size-5" />,
  unlimited: <LockIcon className="size-5" />,
  bilingual: <LanguageIcon className="size-5" />,
};

export default async function HomePage() {
  const t = await getTranslations('Home');
  const chrome = await getTranslations('Chrome');
  const faqT = await getTranslations('Faq');
  const locale = toAppLocale(await getLocale());
  const meta = await getTranslations('Metadata');
  const groupCounts = countToolsByGroup();
  const popularTools = filterTools(buildSearchIndex(locale), {
    query: '',
    group: 'all',
  }).filter((tool) => tool.popular);

  const faqPreview = faqPreviewKeys.map((id) => ({
    id,
    question: faqT(`items.${id}.question`),
    answer: faqT(`items.${id}.answer`),
  }));

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: site.name,
        url: site.url,
        inLanguage: locale === 'bn' ? 'bn-BD' : 'en',
      },
      {
        '@type': 'SoftwareApplication',
        name: site.name,
        url: `${site.url}/${locale}`,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        description: meta('description'),
        inLanguage: locale === 'bn' ? 'bn-BD' : 'en',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        featureList: [
          'PDF merge, split, compress and edit',
          'Image resize, convert and compress',
          'CSV, JSON, hashing and Base64 tools',
          'Bengali and English interface',
        ],
      },
    ],
  };

  return (
    <div className="overflow-x-clip">
      <JsonLd data={structuredData} />
      {/* Hero */}
      <section className="relative isolate">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(65%_55%_at_50%_0%,var(--color-sea-100)_0%,transparent_72%)] dark:bg-[radial-gradient(65%_55%_at_50%_0%,var(--color-sea-950)_0%,transparent_72%)]"
        />

        <div className="mx-auto w-full max-w-6xl px-4 pt-14 pb-16 sm:px-6 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
              {t('eyebrow')}
            </p>
            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl lg:text-6xl">
              {t('title')}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
              {t('subtitle')}
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/tools" className={buttonClass('primary')}>
                {t('primaryCta')}
                <ArrowRightIcon className="size-4" />
              </Link>
              <a href="#how-it-works" className={buttonClass('secondary')}>
                {t('secondaryCta')}
              </a>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{t('status')}</p>
          </div>

          <div className="mx-auto mt-12 max-w-4xl rounded-[1.75rem] border border-border bg-card p-2 shadow-lift">
            <div className="rounded-[1.4rem] bg-surface p-5 sm:p-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">
                    {t('card.title')}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">{t('card.subtitle')}</p>
                </div>
                <span className="w-fit rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
                  {t('card.badge')}
                </span>
              </div>

              <ol className="mt-8 grid gap-4 sm:grid-cols-3">
                {[1, 2, 3].map((step) => (
                  <li key={step} className="rounded-control border border-border bg-card p-4">
                    <span className="flex size-8 items-center justify-center rounded-full bg-sea-100 text-sm font-semibold text-sea-800 dark:bg-sea-950 dark:text-sea-100">
                      {step}
                    </span>
                    <h3 className="mt-3 text-sm font-semibold text-foreground">
                      {step === 1
                        ? t('card.step1Title')
                        : step === 2
                          ? t('card.step2Title')
                          : t('card.step3Title')}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      {step === 1
                        ? t('card.step1Body')
                        : step === 2
                          ? t('card.step2Body')
                          : t('card.step3Body')}
                    </p>
                  </li>
                ))}
              </ol>

              <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                <LockIcon className="size-4 shrink-0 text-primary" />
                {chrome('privacyLine')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Tool groups */}
      <section
        id="tool-groups"
        className="scroll-mt-20 border-y border-border bg-surface py-16 sm:py-20"
      >
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={t('groups.eyebrow')}
            title={t('groups.title')}
            subtitle={t('groups.subtitle')}
          />
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {groupKeys.map((key) => (
              <li key={key}>
                <Link
                  href={`/tools?group=${key}`}
                  className="flex h-full flex-col rounded-card border border-border bg-card p-6 shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lift"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span
                      className={`inline-flex size-11 items-center justify-center rounded-control ${groupAccents[key]}`}
                    >
                      {groupIcons[key]}
                    </span>
                    <span className="rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground">
                      {t(`groups.${key}.phase`)}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-foreground">
                    {t(`groups.${key}.name`)}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                    {t(`groups.${key}.body`)}
                  </p>
                  <div className="mt-4 flex items-start justify-between gap-3">
                    <p className="text-xs font-medium text-primary">
                      {t(`groups.${key}.examples`)}
                    </p>
                    <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                      {t('groups.toolCount', { count: groupCounts[key] })}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Promises */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={t('promises.eyebrow')}
            title={t('promises.title')}
            subtitle={t('promises.subtitle')}
          />
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {promiseKeys.map((key) => (
              <li key={key} className="rounded-card border border-border bg-card p-6">
                <span className="inline-flex size-11 items-center justify-center rounded-control bg-sea-100 text-sea-800 dark:bg-sea-950 dark:text-sea-100">
                  {promiseIcons[key]}
                </span>
                <h3 className="mt-4 text-base font-semibold text-foreground">
                  {t(`promises.${key}.title`)}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t(`promises.${key}.body`)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Popular tools */}
      <section
        id="popular-tools"
        className="scroll-mt-20 border-y border-border bg-surface py-16 sm:py-20"
      >
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={t('popular.eyebrow')}
            title={t('popular.title')}
            subtitle={t('popular.subtitle')}
          />
          <div className="mt-8">
            <PopularTools tools={popularTools} />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 py-16 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={t('how.eyebrow')}
            title={t('how.title')}
            subtitle={t('how.subtitle')}
            align="center"
          />
          <ol className="mt-10 grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((step) => (
              <li key={step} className="rounded-card border border-border bg-card p-6">
                <span className="flex size-10 items-center justify-center rounded-full border border-border bg-surface text-sm font-semibold text-primary">
                  {step}
                </span>
                <h3 className="mt-4 text-base font-semibold text-foreground">
                  {step === 1
                    ? t('how.step1Title')
                    : step === 2
                      ? t('how.step2Title')
                      : t('how.step3Title')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {step === 1
                    ? t('how.step1Body')
                    : step === 2
                      ? t('how.step2Body')
                      : t('how.step3Body')}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Showcase */}
      <section className="bg-sea-950 py-16 text-sea-50 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-marigold-300 uppercase">
              {t('showcase.eyebrow')}
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              {t('showcase.title')}
            </h2>
            <p className="mt-3 leading-relaxed text-pretty text-sea-100">
              {t('showcase.subtitle')}
            </p>
          </div>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {showcaseKeys.map((key) => (
              <li key={key} className="rounded-card border border-sea-800 bg-sea-900 p-6">
                <h3 className="text-base font-semibold text-sea-50">
                  {t(`showcase.${key}.title`)}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-sea-100">
                  {t(`showcase.${key}.body`)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* What is FilePolish */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
            {t('about.title')}
          </h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">{t('about.p1')}</p>
          <p className="mt-3 leading-relaxed text-muted-foreground">{t('about.p2')}</p>
          <ButtonLink href="/about" variant="secondary" className="mt-6">
            {chrome('nav.about')}
            <ArrowRightIcon className="size-4" />
          </ButtonLink>
        </div>
      </section>

      {/* Trust */}
      <section className="border-y border-border bg-surface py-16 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading title={t('trust.title')} subtitle={t('trust.subtitle')} />
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {trustKeys.map((key) => (
              <li key={key} className="flex gap-4 rounded-card border border-border bg-card p-5">
                <ShieldIcon className="mt-0.5 size-5 shrink-0 text-primary" />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    {t(`trust.${key}.title`)}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {t(`trust.${key}.body`)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* FAQ preview */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
          <SectionHeading title={t('faq.title')} subtitle={t('faq.subtitle')} />
          <div className="mt-8 rounded-card border border-border bg-card px-5">
            <FaqList items={faqPreview} />
          </div>
          <ButtonLink href="/faq" variant="secondary" className="mt-6">
            {t('faq.cta')}
            <ArrowRightIcon className="size-4" />
          </ButtonLink>
        </div>
      </section>

      {/* Optional donation card */}
      {site.donationUrl ? (
        <section className="pb-16 sm:pb-20">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
            <div className="flex flex-col gap-5 rounded-card border border-border bg-card p-6 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <div>
                <h2 className="text-xl font-semibold text-foreground">{t('donation.title')}</h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                  {t('donation.body')}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{t('donation.note')}</p>
              </div>
              <ExternalButtonLink href={site.donationUrl}>{t('donation.cta')}</ExternalButtonLink>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
