import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/button-link';
import { PageHeader } from '@/components/page-header';
import { contentMetadata } from '@/lib/seo';
import type { LocalePageProps } from '@/types/page';

const itemIds = ['local', 'editor', 'images', 'data', 'bengali', 'free', 'devices', 'pwa'] as const;

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/features', 'features');
}

export default async function FeaturesPage() {
  const t = await getTranslations('Features');

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />

      <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {itemIds.map((id, index) => (
          <li key={id} className="rounded-card border border-border bg-card p-6 shadow-card">
            <span className="text-xs font-semibold tracking-wide text-primary">
              {String(index + 1).padStart(2, '0')}
            </span>
            <h2 className="mt-3 text-base font-semibold text-foreground">
              {t(`items.${id}.title`)}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t(`items.${id}.body`)}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-10 flex flex-col gap-4 rounded-card border border-border bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-relaxed text-muted-foreground">{t('closing')}</p>
        <ButtonLink href="/about" variant="secondary">
          {t('cta')}
        </ButtonLink>
      </div>
    </div>
  );
}
