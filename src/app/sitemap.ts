import type { MetadataRoute } from 'next';
import { site } from '@/config/site';
import { getReadyTools } from '@/tools/registry';

const STATIC_PATHS = [
  '',
  '/tools',
  '/features',
  '/faq',
  '/security',
  '/about',
  '/contact',
  '/donation',
  '/privacy',
  '/terms',
  '/cookies',
] as const;

const LOCALES = ['en', 'bn'] as const;

function languages(path: string) {
  return {
    languages: {
      en: `/en${path}`,
      bn: `/bn${path}`,
      'x-default': `/en${path}`,
    },
  };
}

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [];

  for (const path of STATIC_PATHS) {
    for (const locale of LOCALES) {
      entries.push({
        url: `${site.url}/${locale}${path}`,
        lastModified: now,
        changeFrequency: path === '' ? 'weekly' : 'monthly',
        priority: path === '' ? 1 : path === '/tools' ? 0.9 : 0.6,
        alternates: languages(path),
      });
    }
  }

  for (const tool of getReadyTools()) {
    const path = `/tools/${tool.slug}`;
    for (const locale of LOCALES) {
      entries.push({
        url: `${site.url}/${locale}${path}`,
        lastModified: now,
        changeFrequency: 'monthly',
        priority: 0.7,
        alternates: languages(path),
      });
    }
  }

  return entries;
}
