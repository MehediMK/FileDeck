import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { relatedTools, type ToolMeta } from '@/tools/registry';
import type { AppLocale } from '@/i18n/locale';
import { ShieldIcon } from '@/components/icons';

export async function ToolLayout({
  tool,
  locale,
  children,
  fullWidth = false,
}: {
  tool: ToolMeta;
  locale: AppLocale;
  children: ReactNode;
  fullWidth?: boolean;
}) {
  const t = await getTranslations('ToolPage');
  const groups = await getTranslations('Tools.groups');
  const tools = await getTranslations('Tools');
  const related = relatedTools(tool);

  return (
    <div
      className={
        fullWidth
          ? 'mx-auto w-full px-4 py-10 sm:px-6 sm:py-14'
          : 'mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14'
      }
    >
      <nav aria-label={t('breadcrumbLabel')} className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="inline-flex min-h-11 items-center hover:text-foreground">
              {t('breadcrumbHome')}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/tools" className="inline-flex min-h-11 items-center hover:text-foreground">
              {t('breadcrumbTools')}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-foreground">
            {tool.name[locale]}
          </li>
        </ol>
      </nav>

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted-foreground">
            {groups(tool.group)}
          </span>
          {tool.runsOn === 'ai-server' ? (
            <span
              title={tools('aiHint')}
              className="rounded-full bg-accent px-2 py-1 text-xs font-bold tracking-wide text-accent-foreground uppercase"
            >
              {tools('aiBadge')}
            </span>
          ) : null}
          {tool.status === 'ready' ? (
            <span className="rounded-full bg-sea-100 px-2.5 py-1 text-xs font-semibold text-sea-800 dark:bg-sea-950 dark:text-sea-100">
              {t('ready')}
            </span>
          ) : (
            <span className="rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {t('phase', { phase: tool.phase })}
            </span>
          )}
        </div>

        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
          {tool.name[locale]}
        </h1>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
          {tool.blurb[locale]}
        </p>

        <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
          <ShieldIcon className="mt-0.5 size-4 shrink-0 text-primary" />
          {tool.runsOn === 'ai-server' ? t('privacyAi') : t('privacyLocal')}
        </p>
      </header>

      <div className={fullWidth ? 'mt-8 w-full' : 'mt-8'}>{children}</div>

      {related.length > 0 ? (
        <div className={fullWidth ? 'mt-12 w-full' : 'mt-12 border-t border-border pt-8'}>
          <div className={fullWidth ? 'mx-auto w-full max-w-6xl px-4 sm:px-6' : ''}>
            <h2 className="text-base font-semibold text-foreground">{t('related')}</h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-3">
              {related.map((item) => (
                <li key={item.slug}>
                  {item.status === 'ready' ? (
                    <Link
                      href={`/tools/${item.slug}`}
                      className="flex min-h-11 items-center justify-between gap-2 rounded-control border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:border-primary/50 hover:bg-surface-strong"
                    >
                      {item.name[locale]}
                    </Link>
                  ) : (
                    <div className="flex min-h-11 items-center justify-between gap-2 rounded-control border border-dashed border-border bg-card px-3 py-2 text-sm text-muted-foreground">
                      <span>{item.name[locale]}</span>
                      <span className="text-xs whitespace-nowrap">
                        {t('phase', { phase: item.phase })}
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <Link
              href="/tools"
              className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
            >
              {t('backToTools')}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
