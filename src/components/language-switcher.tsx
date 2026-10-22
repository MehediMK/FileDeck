'use client';

import { useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

/**
 * Swaps the locale segment while keeping the current pathname.
 * A real <button> so keyboard and screen readers get the same behaviour.
 */
export function LanguageSwitcher() {
  const t = useTranslations('Chrome');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const target = routing.locales.find((candidate) => candidate !== locale) ?? routing.defaultLocale;
  const label = target === 'bn' ? t('bengali') : t('english');

  function switchLocale() {
    const hash = window.location.hash;
    startTransition(() => {
      router.replace(`${pathname}${hash}`, { locale: target });
    });
  }

  return (
    <button
      type="button"
      onClick={switchLocale}
      aria-label={`${t('languageLabel')}: ${label}`}
      lang={target}
      disabled={pending}
      className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control border border-border bg-card px-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-strong disabled:opacity-60 sm:px-3"
    >
      <GlobeIcon />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function GlobeIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M3.8 12h16.4M12 3.5c2.1 2.3 3.2 5.2 3.2 8.5s-1.1 6.2-3.2 8.5c-2.1-2.3-3.2-5.2-3.2-8.5s1.1-6.2 3.2-8.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
