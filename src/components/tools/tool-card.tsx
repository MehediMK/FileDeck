'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import type { SearchableTool } from '@/tools/search';
import { ArrowRightIcon } from '@/components/icons';

export function ToolCard({ tool }: { tool: SearchableTool }) {
  const t = useTranslations('Tools');
  const group = t(`groups.${tool.group}`);

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {group}
          </span>
          {tool.runsOn === 'ai-server' ? (
            <span
              title={t('aiHint')}
              className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-accent-foreground uppercase"
            >
              {t('aiBadge')}
            </span>
          ) : null}
        </div>
        {tool.status === 'ready' ? (
          <span className="rounded-full bg-sea-100 px-2 py-0.5 text-xs font-semibold text-sea-800 dark:bg-sea-950 dark:text-sea-100">
            {t('ready')}
          </span>
        ) : (
          <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
            {t('phase', { phase: tool.phase })}
          </span>
        )}
      </div>
      <h3 className="mt-3 text-base font-semibold text-foreground">{tool.name}</h3>
      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{tool.blurb}</p>
      <span
        className={`mt-4 inline-flex items-center gap-1.5 text-sm font-medium ${
          tool.status === 'ready' ? 'text-primary' : 'text-muted-foreground'
        }`}
      >
        {tool.status === 'ready' ? t('openTool') : t('inDevelopment')}
        {tool.status === 'ready' ? <ArrowRightIcon className="size-4" /> : null}
      </span>
    </>
  );

  if (tool.status === 'ready') {
    return (
      <Link
        href={`/tools/${tool.slug}`}
        data-testid={`tool-card-${tool.slug}`}
        className="flex h-full flex-col rounded-card border border-border bg-card p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lift"
      >
        {body}
      </Link>
    );
  }

  return (
    <article
      data-testid={`tool-card-${tool.slug}`}
      className="flex h-full flex-col rounded-card border border-border bg-card p-5"
    >
      {body}
    </article>
  );
}
