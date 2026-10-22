'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { SearchableTool, ToolGroupFilter } from '@/tools/search';
import { ToolCard } from './tools/tool-card';

const GROUPS: ToolGroupFilter[] = ['all', 'pdf', 'image', 'write', 'file'];

export function PopularTools({ tools }: { tools: SearchableTool[] }) {
  const t = useTranslations('Home.popular');
  const groups = useTranslations('Tools.groups');
  const [group, setGroup] = useState<ToolGroupFilter>('all');
  const visible = group === 'all' ? tools : tools.filter((tool) => tool.group === group);

  return (
    <div>
      <div role="group" aria-label={t('filterLabel')} className="flex flex-wrap gap-2">
        {GROUPS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={group === key}
            onClick={() => setGroup(key)}
            className={`inline-flex min-h-9 items-center rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
              group === key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:bg-surface-strong hover:text-foreground'
            }`}
          >
            {key === 'all' ? t('all') : groups(key)}
          </button>
        ))}
      </div>

      {visible.length > 0 ? (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((tool) => (
            <li key={tool.slug}>
              <ToolCard tool={tool} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-control border border-dashed border-border bg-surface px-5 py-8 text-center text-sm text-muted-foreground">
          {t('empty')}
        </p>
      )}
    </div>
  );
}
