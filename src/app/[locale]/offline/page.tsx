import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { buttonClass } from '@/components/button-link';
import { OfflineRetry } from '@/components/pwa/offline-retry';
import type { LocalePageProps } from '@/types/page';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Offline' });
  return {
    title: t('title'),
    robots: { index: false, follow: false },
  };
}

export default async function OfflinePage() {
  const t = await getTranslations('Offline');

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-start px-4 py-20 sm:px-6">
      <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Offline</p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        {t('title')}
      </h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">{t('body')}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/tools" className={buttonClass('secondary')}>
          {t('toolsCta')}
        </Link>
        <OfflineRetry />
      </div>
    </div>
  );
}
