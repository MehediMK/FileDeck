import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/button-link';
import { PageHeader } from '@/components/page-header';
import { contentMetadata } from '@/lib/seo';
import type { LocalePageProps } from '@/types/page';

const sectionIds = ['local', 'ai', 'csp', 'storage', 'limits', 'logs', 'disclosure'] as const;

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/security', 'security');
}

export default async function SecurityPage() {
  const t = await getTranslations('Security');
  const common = await getTranslations('Common');

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6 sm:py-16">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />

      <div className="mt-10 space-y-4">
        {sectionIds.map((id, index) => (
          <section
            key={id}
            className="rounded-card border border-border bg-card p-6"
            aria-labelledby={`${id}-heading`}
          >
            <div className="flex items-start gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sea-100 text-sm font-semibold text-sea-800 dark:bg-sea-950 dark:text-sea-100">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                <h2 id={`${id}-heading`} className="text-base font-semibold text-foreground">
                  {t(`sections.${id}.title`)}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t(`sections.${id}.body`)}
                </p>
              </div>
            </div>
          </section>
        ))}
      </div>

      <aside className="mt-10 flex flex-col gap-4 rounded-card border border-border bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-relaxed text-muted-foreground">{common('privacyShort')}</p>
        <ButtonLink href="/contact" variant="secondary">
          {common('contactCta')}
        </ButtonLink>
      </aside>
    </div>
  );
}
