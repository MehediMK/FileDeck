import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

/** Social card shared by every route; one card per locale. */
export function socialImages(locale: string) {
  const suffix = locale === 'bn' ? 'bn' : 'en';
  return [
    {
      url: `/og-${suffix}.png`,
      width: 1200,
      height: 630,
      alt:
        suffix === 'bn'
          ? 'FilePolish — আপনার ফাইল আপনার কাছেই থাকে'
          : 'FilePolish — your files stay on your device',
    },
  ];
}

/** Canonical + hreflang for a path without a locale prefix. */
export function alternatesFor(locale: string, path: string) {
  const suffix = path === '/' ? '' : path;
  return {
    canonical: `/${locale}${suffix}`,
    languages: {
      en: `/en${suffix}`,
      bn: `/bn${suffix}`,
      'x-default': `/en${suffix}`,
    },
  };
}

/**
 * Builds page metadata from `Metadata.pages.<key>` so every route has a unique
 * title, description, canonical and social card in both locales.
 */
export async function contentMetadata(
  locale: string,
  path: string,
  key: string,
): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: `Metadata.pages.${key}` });
  const title = t('title');
  const description = t('description');

  return {
    title,
    description,
    alternates: alternatesFor(locale, path),
    openGraph: {
      title,
      description,
      url: `/${locale}${path === '/' ? '' : path}`,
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
