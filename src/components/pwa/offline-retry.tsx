'use client';

import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';

export function OfflineRetry() {
  const t = useTranslations('Offline');
  return (
    <button
      type="button"
      className={buttonClass('primary')}
      onClick={() => window.location.reload()}
    >
      {t('retryCta')}
    </button>
  );
}
