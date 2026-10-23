import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ToolLoader } from '@/components/tools/tool-loader';
import { ToolLayout } from '@/components/tools/tool-layout';
import { toAppLocale } from '@/i18n/locale';
import { alternatesFor } from '@/lib/seo';
import { getReadyTools, getTool } from '@/tools/registry';

type ToolPageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return getReadyTools().map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({ params }: ToolPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const tool = getTool(slug);

  if (!tool || tool.status !== 'ready') return {};

  const appLocale = toAppLocale(locale);
  const title = tool.seo.title[appLocale];
  const description = tool.seo.description[appLocale];

  return {
    title,
    description,
    alternates: alternatesFor(locale, `/tools/${slug}`),
    openGraph: {
      title,
      description,
      url: `/${locale}/tools/${slug}`,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function ToolPage({ params }: ToolPageProps) {
  const { locale, slug } = await params;
  const tool = getTool(slug);
  const componentKey = tool?.componentKey;

  if (!tool || tool.status !== 'ready' || !componentKey) notFound();

  return (
    <ToolLayout tool={tool} locale={toAppLocale(locale)}>
      <ToolLoader componentKey={componentKey} slug={slug} />
    </ToolLayout>
  );
}
