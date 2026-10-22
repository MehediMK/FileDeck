import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/page-header';
import { ToolCatalogue } from '@/components/tool-catalogue';
import { toAppLocale } from '@/i18n/locale';
import { contentMetadata } from '@/lib/seo';
import { buildSearchIndex } from '@/tools/search';
import type { LocalePageProps } from '@/types/page';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/tools', 'tools');
}

export default async function ToolsPage() {
  const t = await getTranslations('Tools');
  const locale = toAppLocale(await getLocale());

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />
      <ToolCatalogue tools={buildSearchIndex(locale)} />
      <p className="mt-10 rounded-card border border-border bg-surface p-5 text-sm leading-relaxed text-muted-foreground">
        {t('note')}
      </p>
    </div>
  );
}
