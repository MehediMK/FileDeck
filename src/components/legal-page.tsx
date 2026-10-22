import { getTranslations } from 'next-intl/server';
import { ButtonLink } from './button-link';
import { PageHeader } from './page-header';

type LegalNamespace = 'Privacy' | 'Terms' | 'Cookies';

type LegalPageProps = {
  namespace: LegalNamespace;
  sections: readonly string[];
};

export async function LegalPage({ namespace, sections }: LegalPageProps) {
  const t = await getTranslations(namespace);
  const common = await getTranslations('Common');

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 sm:py-16">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />

      <p className="mt-8 rounded-card border border-marigold-300 bg-marigold-100 p-4 text-sm font-medium text-marigold-800 dark:border-marigold-600 dark:bg-marigold-800 dark:text-marigold-100">
        {common('draft')}
      </p>
      <p className="mt-3 text-sm text-muted-foreground">{common('lastUpdated')}</p>

      <div className="mt-10 space-y-9">
        {sections.map((id) => (
          <section key={id} aria-labelledby={`${id}-heading`}>
            <h2
              id={`${id}-heading`}
              className="text-xl font-semibold tracking-tight text-foreground"
            >
              {t(`sections.${id}.title`)}
            </h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{t(`sections.${id}.body`)}</p>
          </section>
        ))}
      </div>

      <aside className="mt-12 rounded-card border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold text-foreground">{common('questionsTitle')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {common('privacyShort')}
        </p>
        <ButtonLink href="/contact" variant="secondary" className="mt-4">
          {common('contactCta')}
        </ButtonLink>
      </aside>
    </div>
  );
}
