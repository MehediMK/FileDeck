import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ToolLoader } from '@/components/tools/tool-loader';
import { JsonLd } from '@/components/seo/json-ld';
import { ToolLayout } from '@/components/tools/tool-layout';
import { toAppLocale } from '@/i18n/locale';
import { alternatesFor, socialImages } from '@/lib/seo';
import { site } from '@/config/site';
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
      images: socialImages(locale),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: socialImages(locale).map((image) => image.url),
    },
  };
}

export default async function ToolPage({ params }: ToolPageProps) {
  const { locale, slug } = await params;
  const tool = getTool(slug);
  const componentKey = tool?.componentKey;

  if (!tool || tool.status !== 'ready' || !componentKey) notFound();

  const appLocale = toAppLocale(locale);
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.name[appLocale],
    description: tool.seo.description[appLocale],
    url: `${site.url}/${locale}/tools/${slug}`,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    inLanguage: locale === 'bn' ? 'bn-BD' : 'en',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    isPartOf: { '@type': 'WebSite', name: site.name, url: site.url },
  };

  return (
    <ToolLayout tool={tool} locale={appLocale} fullWidth={tool.fullWidth}>
      <JsonLd data={structuredData} />
      <ToolLoader componentKey={componentKey} slug={slug} />
    </ToolLayout>
  );
}
