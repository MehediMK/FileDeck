import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/button-link';
import { PageHeader } from '@/components/page-header';
import { contentMetadata } from '@/lib/seo';
import type { LocalePageProps } from '@/types/page';

const principleIds = ['privacy', 'honesty', 'language', 'access'] as const;

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/about', 'about');
}

export default async function AboutPage() {
  const t = await getTranslations('About');

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6 sm:py-16">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />

      <section className="mt-12 max-w-3xl">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{t('whyTitle')}</h2>
        <p className="mt-3 leading-relaxed text-muted-foreground">{t('whyBody')}</p>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          {t('principlesTitle')}
        </h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {principleIds.map((id) => (
            <li key={id} className="rounded-card border border-border bg-card p-6">
              <h3 className="text-base font-semibold text-foreground">
                {t(`principles.${id}.title`)}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {t(`principles.${id}.body`)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-12 grid gap-4 sm:grid-cols-2">
        <section className="rounded-card border border-border bg-surface p-6">
          <h2 className="text-lg font-semibold text-foreground">{t('buildTitle')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('buildBody')}</p>
        </section>
        <section className="rounded-card border border-border bg-surface p-6">
          <h2 className="text-lg font-semibold text-foreground">{t('statusTitle')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('statusBody')}</p>
        </section>
      </div>

      <ButtonLink href="/#popular-jobs" className="mt-8">
        {t('cta')}
      </ButtonLink>
    </div>
  );
}
