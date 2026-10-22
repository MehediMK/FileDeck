import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ExternalButtonLink } from '@/components/button-link';
import { PageHeader } from '@/components/page-header';
import { site } from '@/config/site';
import { contentMetadata } from '@/lib/seo';
import type { LocalePageProps } from '@/types/page';

const itemIds = ['hosting', 'ai', 'quality'] as const;

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/donation', 'donation');
}

export default async function DonationPage() {
  const t = await getTranslations('Donation');

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6 sm:py-16">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />

      <h2 className="mt-12 text-xl font-semibold tracking-tight text-foreground">
        {t('whereTitle')}
      </h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-3">
        {itemIds.map((id) => (
          <li key={id} className="rounded-card border border-border bg-card p-5">
            <h3 className="text-sm font-semibold text-foreground">{t(`items.${id}.title`)}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t(`items.${id}.body`)}
            </p>
          </li>
        ))}
      </ul>

      <section className="mt-10 rounded-card border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold text-foreground">{t('noteTitle')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('noteBody')}</p>

        <div className="mt-6">
          {site.donationUrl ? (
            <ExternalButtonLink href={site.donationUrl}>{t('cta')}</ExternalButtonLink>
          ) : (
            <p className="rounded-control border border-dashed border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
              {t('unavailable')}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
