import { getTranslations } from 'next-intl/server';
import { site } from '@/config/site';

export async function SiteFooter() {
  const t = await getTranslations('Footer');
  const chrome = await getTranslations('Chrome');
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div>
          <p className="text-base font-semibold text-foreground">{site.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t('tagline')}</p>
          <p className="mt-3 text-sm text-muted-foreground">{chrome('privacyLine')}</p>
        </div>
        <p className="text-sm text-muted-foreground">
          © {year} {site.name}. {t('builtWith')}
        </p>
      </div>
    </footer>
  );
}
