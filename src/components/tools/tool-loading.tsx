'use client';

import { useTranslations } from 'next-intl';

export function ToolLoading() {
  const t = useTranslations('ToolPage');

  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center rounded-card border border-border bg-surface px-6 py-16 text-center"
    >
      <span
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-2 border-border border-t-primary"
      />
      <p className="mt-4 text-sm font-medium text-foreground">{t('loading')}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t('loadingHint')}</p>
    </div>
  );
}
