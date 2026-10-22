'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, Link } from '@/i18n/navigation';
import { filterTools, type SearchableTool } from '@/tools/search';
import { CloseIcon, SearchIcon } from '@/components/icons';

export function SearchDialog({ tools }: { tools: SearchableTool[] }) {
  const t = useTranslations('Search');
  const groups = useTranslations('Tools.groups');
  const toolLabels = useTranslations('Tools');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if (
        (event.key === '/' && !typing) ||
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')
      ) {
        event.preventDefault();
        setActive(0);
        setOpen(true);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) dialog.showModal();
      inputRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const results = useMemo(() => {
    if (!query.trim()) {
      const popular = tools.filter((tool) => tool.popular);
      const source = popular.length > 0 ? popular : tools.filter((tool) => tool.status === 'ready');
      return source
        .sort((a, b) => (a.status === b.status ? 0 : a.status === 'ready' ? -1 : 1))
        .slice(0, 8);
    }
    return filterTools(tools, { query, group: 'all' }).slice(0, 8);
  }, [tools, query]);

  const activeTool = results[active] ?? results[0];

  function navigate(tool: SearchableTool) {
    if (tool.status !== 'ready') return;
    setOpen(false);
    router.push(`/tools/${tool.slug}`);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setActive(0);
          setOpen(true);
        }}
        aria-label={t('label')}
        aria-haspopup="dialog"
        className="inline-flex h-11 w-11 items-center justify-center gap-2 rounded-control border border-border bg-card px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-strong hover:text-foreground sm:px-3 xl:w-auto xl:justify-start"
      >
        <SearchIcon className="size-4" />
        <span className="hidden xl:inline">{t('label')}</span>
        <kbd className="hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] xl:inline">
          /
        </kbd>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="search-title"
        onClose={() => setOpen(false)}
        onCancel={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setOpen(false);
        }}
        className="m-auto max-h-[min(80vh,42rem)] w-[min(44rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-border bg-background p-0 text-foreground shadow-lift backdrop:bg-ink-950/60"
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
          <h2 id="search-title" className="sr-only">
            {t('label')}
          </h2>
          <input
            ref={inputRef}
            type="search"
            autoComplete="off"
            role="combobox"
            aria-label={t('label')}
            aria-expanded={open}
            aria-controls="search-results"
            aria-autocomplete="list"
            aria-activedescendant={activeTool ? `search-option-${activeTool.slug}` : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActive((current) => Math.min(current + 1, Math.max(results.length - 1, 0)));
              }
              if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActive((current) => Math.max(current - 1, 0));
              }
              if (event.key === 'Enter' && activeTool) {
                event.preventDefault();
                navigate(activeTool);
              }
            }}
            placeholder={t('placeholder')}
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t('close')}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-strong hover:text-foreground"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {results.length > 0 ? (
            <>
              <p className="px-3 pt-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {query.trim() ? t('resultsLabel') : t('popularTitle')}
              </p>
              <ul id="search-results" role="listbox" aria-label={t('label')} className="mt-1">
                {results.map((tool, index) => (
                  <li
                    key={tool.slug}
                    id={`search-option-${tool.slug}`}
                    role="option"
                    aria-selected={index === active}
                    aria-disabled={tool.status !== 'ready'}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => navigate(tool)}
                    className={`rounded-control px-3 py-2.5 ${
                      index === active ? 'bg-surface-strong' : ''
                    } ${tool.status === 'ready' ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-foreground">{tool.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {tool.runsOn === 'ai-server' ? `${toolLabels('aiBadge')} · ` : null}
                        {tool.status === 'ready'
                          ? groups(tool.group)
                          : t('inDevelopment', { phase: tool.phase })}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
                      {tool.blurb}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="px-4 py-12 text-center">
              <p className="text-sm font-semibold text-foreground">
                {query.trim() ? t('noResults', { query }) : t('startTyping')}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                {t('noResultsHint')}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
          <span>{t('hint')}</span>
          <Link
            href="/tools"
            onClick={() => setOpen(false)}
            className="inline-flex min-h-9 items-center font-medium text-primary hover:underline"
          >
            {t('viewAll')}
          </Link>
        </div>
      </dialog>
    </>
  );
}
