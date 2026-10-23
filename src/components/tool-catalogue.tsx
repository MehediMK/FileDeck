'use client';

import { useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { filterTools, type SearchableTool, type ToolGroupFilter } from '@/tools/search';
import { CloseIcon, SearchIcon } from '@/components/icons';
import { ToolCard } from './tools/tool-card';

const GROUPS: ToolGroupFilter[] = ['all', 'pdf', 'image', 'write', 'file'];
const URL_CHANGE_EVENT = 'filepolish:urlchange';

function subscribeToUrl(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(URL_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(URL_CHANGE_EVENT, onChange);
  };
}

function getUrlSearch() {
  return window.location.search;
}

function getServerUrlSearch() {
  return '';
}

export function ToolCatalogue({ tools }: { tools: SearchableTool[] }) {
  const t = useTranslations('Tools');
  const urlSearch = useSyncExternalStore(subscribeToUrl, getUrlSearch, getServerUrlSearch);
  const [query, setQuery] = useState('');
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([]);

  const groupParam = new URLSearchParams(urlSearch).get('group');
  const group: ToolGroupFilter =
    groupParam && GROUPS.includes(groupParam as ToolGroupFilter)
      ? (groupParam as ToolGroupFilter)
      : 'all';

  const counts = useMemo(() => {
    const result: Record<ToolGroupFilter, number> = {
      all: tools.length,
      pdf: 0,
      image: 0,
      write: 0,
      file: 0,
    };
    for (const tool of tools) result[tool.group] += 1;
    return result;
  }, [tools]);

  const results = useMemo(() => filterTools(tools, { query, group }), [tools, query, group]);

  function chooseGroup(nextGroup: ToolGroupFilter) {
    const params = new URLSearchParams(window.location.search);
    if (nextGroup === 'all') params.delete('group');
    else params.set('group', nextGroup);

    const search = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`,
    );
    window.dispatchEvent(new Event(URL_CHANGE_EVENT));
  }

  function clearFilters() {
    setQuery('');
    chooseGroup('all');
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') nextIndex = (index + 1) % GROUPS.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + GROUPS.length) % GROUPS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = GROUPS.length - 1;

    if (nextIndex === null) return;
    event.preventDefault();
    const nextGroup = GROUPS[nextIndex];
    if (!nextGroup) return;
    chooseGroup(nextGroup);
    tabsRef.current[nextIndex]?.focus();
  }

  return (
    <div className="mt-8">
      <div
        role="tablist"
        aria-label={t('tabsLabel')}
        className="flex flex-wrap gap-1 rounded-control border border-border bg-surface p-1"
      >
        {GROUPS.map((key, index) => (
          <button
            key={key}
            ref={(element) => {
              tabsRef.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`catalogue-tab-${key}`}
            aria-selected={group === key}
            aria-controls="catalogue-panel"
            tabIndex={group === key ? 0 : -1}
            onClick={() => chooseGroup(key)}
            onKeyDown={(event) => onTabKeyDown(event, index)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-control px-3.5 py-1.5 text-sm font-medium transition-colors ${
              group === key
                ? 'bg-card text-foreground shadow-card'
                : 'text-muted-foreground hover:bg-card/70 hover:text-foreground'
            }`}
          >
            {key === 'all' ? t('all') : t(`groups.${key}`)}
            <span className="rounded-full bg-surface-strong px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">
              {counts[key]}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-5">
        <label htmlFor="catalogue-search" className="sr-only">
          {t('searchLabel')}
        </label>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            id="catalogue-search"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('searchPlaceholder')}
            className="h-11 w-full rounded-control border border-border bg-card pr-11 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t('clearSearch')}
              className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-strong hover:text-foreground"
            >
              <CloseIcon className="size-4" />
            </button>
          ) : null}
        </div>
      </div>

      <p aria-live="polite" className="mt-4 text-sm text-muted-foreground">
        {t('results', { count: results.length })}
      </p>

      <div
        id="catalogue-panel"
        role="tabpanel"
        aria-labelledby={`catalogue-tab-${group}`}
        className="mt-4"
      >
        {results.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((tool) => (
              <li key={tool.slug}>
                <ToolCard tool={tool} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-card border border-dashed border-border bg-surface px-6 py-12 text-center">
            <p className="text-base font-semibold text-foreground">{t('noResultsTitle')}</p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
              {t('noResultsBody')}
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-control border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-strong"
            >
              {t('clearFilters')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
