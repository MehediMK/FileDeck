import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/button-link';
import { FaqList } from '@/components/faq-list';
import { PageHeader } from '@/components/page-header';
import { contentMetadata } from '@/lib/seo';
import { JsonLd } from '@/components/seo/json-ld';
import type { LocalePageProps } from '@/types/page';

const itemIds = [
  'upload',
  'free',
  'account',
  'ai',
  'languages',
  'offline',
  'limits',
  'watermark',
  'editor',
  'bengaliPdf',
  'office',
  'tracking',
  'mobile',
  'bugs',
] as const;

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/faq', 'faq');
}

export default async function FaqPage() {
  const t = await getTranslations('Faq');
  const items = itemIds.map((id) => ({
    id,
    question: t(`items.${id}.question`),
    answer: t(`items.${id}.answer`),
  }));

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6 sm:py-16">
      <JsonLd data={structuredData} />
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />

      <div className="mt-10 rounded-card border border-border bg-card px-5 shadow-card sm:px-6">
        <FaqList items={items} />
      </div>

      <aside className="mt-10 flex flex-col gap-4 rounded-card border border-border bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{t('contactTitle')}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('contactBody')}</p>
        </div>
        <ButtonLink href="/contact" variant="secondary">
          {t('contactCta')}
        </ButtonLink>
      </aside>
    </div>
  );
}
