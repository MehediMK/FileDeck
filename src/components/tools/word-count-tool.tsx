'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadText, safeBaseName } from '@/lib/download';
import {
  analyzeText,
  defaultWordCountOptions,
  formatWordCountReport,
  readingMinutes,
  selectedCounts,
  type WordCountOptions,
  type WordCountResult,
} from '@/tools/word-count/logic';
import type { WordCountRequest, WordCountResponse } from '@/tools/word-count/protocol';
import { FileDrop } from './file-drop';

const MAX_BYTES = 5 * 1024 * 1024;
const PREVIEW_LIMIT = 200_000;
const ACCEPT =
  '.txt,.md,.markdown,.csv,.json,.log,.tsv,text/plain,text/markdown,text/csv,application/json';

const optionKeys = [
  'words',
  'characters',
  'charactersNoSpaces',
  'sentences',
  'paragraphs',
] as const;

type Stage = 'empty' | 'options' | 'working' | 'done' | 'error';
type Source = { label: string; text: string; size: number };
type ErrorKey = 'wrongType' | 'tooLarge' | 'empty' | 'unreadable' | 'failed';

export function WordCountTool() {
  const t = useTranslations('WordCount');
  const locale = useLocale();
  const [stage, setStage] = useState<Stage>('empty');
  const [source, setSource] = useState<Source | null>(null);
  const [result, setResult] = useState<WordCountResult | null>(null);
  const [options, setOptions] = useState<WordCountOptions>(defaultWordCountOptions);
  const [pasteValue, setPasteValue] = useState('');
  const [progress, setProgress] = useState(0);
  const [errorKey, setErrorKey] = useState<ErrorKey | null>(null);
  const [retryTo, setRetryTo] = useState<'empty' | 'options'>('empty');
  const workerRef = useRef<Worker | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const preview = useMemo(() => {
    if (!source) return null;
    if (source.text.length > PREVIEW_LIMIT) return null;
    return analyzeText(source.text);
  }, [source]);

  const numberFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const selected = optionKeys.filter((key) => options[key]).length;

  function reset() {
    workerRef.current?.terminate();
    workerRef.current = null;
    setSource(null);
    setResult(null);
    setErrorKey(null);
    setProgress(0);
    setPasteValue('');
    setStage('empty');
  }

  function fail(key: ErrorKey, retry: 'empty' | 'options') {
    setErrorKey(key);
    setRetryTo(retry);
    setStage('error');
  }

  async function handleFile(file: File) {
    setErrorKey(null);

    if (file.size > MAX_BYTES) {
      fail('tooLarge', 'empty');
      return;
    }

    if (!isTextFile(file)) {
      fail('wrongType', 'empty');
      return;
    }

    if (file.size === 0) {
      fail('empty', 'empty');
      return;
    }

    try {
      const text = await file.text();
      if (!text.trim()) {
        fail('empty', 'empty');
        return;
      }
      setSource({ label: file.name, text, size: file.size });
      setStage('options');
    } catch {
      fail('unreadable', 'empty');
    }
  }

  function usePaste() {
    if (!pasteValue.trim()) return;
    const size = new Blob([pasteValue]).size;
    if (size > MAX_BYTES) {
      fail('tooLarge', 'empty');
      return;
    }
    setSource({
      label: t('pastedText'),
      text: pasteValue,
      size,
    });
    setStage('options');
    setErrorKey(null);
  }

  function toggleOption(key: (typeof optionKeys)[number]) {
    setOptions((current) => ({ ...current, [key]: !current[key] }));
  }

  function run() {
    if (!source || selected === 0) return;

    setStage('working');
    setProgress(0.05);
    setErrorKey(null);

    const minimum = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 300);
    });
    const worker = new Worker(new URL('../../workers/word-count.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = async (event: MessageEvent<WordCountResponse>) => {
      if (!mountedRef.current || workerRef.current !== worker) return;
      const message = event.data;

      if (message.type === 'progress') {
        setProgress(Math.max(0.05, Math.min(1, message.value)));
        return;
      }

      if (message.type === 'error') {
        worker.terminate();
        workerRef.current = null;
        fail('failed', 'options');
        return;
      }

      if (message.type === 'result') {
        await minimum;
        if (!mountedRef.current || workerRef.current !== worker) return;
        setResult(message.result);
        setProgress(1);
        setStage('done');
        worker.terminate();
        workerRef.current = null;
      }
    };

    worker.onerror = () => {
      if (workerRef.current !== worker) return;
      worker.terminate();
      workerRef.current = null;
      fail('failed', 'options');
    };

    worker.postMessage({ type: 'word-count', text: source.text } satisfies WordCountRequest);
  }

  function cancel() {
    workerRef.current?.terminate();
    workerRef.current = null;
    setProgress(0);
    setStage('options');
  }

  function downloadReport() {
    if (!source || !result) return;

    const generatedAt = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date());

    const report = formatWordCountReport({
      result,
      options,
      fileName: source.label,
      generatedAt,
      labels: {
        heading: t('report.heading'),
        file: t('report.file'),
        generated: t('report.generated'),
        words: t('options.words'),
        characters: t('options.characters'),
        charactersNoSpaces: t('options.charactersNoSpaces'),
        sentences: t('options.sentences'),
        paragraphs: t('options.paragraphs'),
        readingTime: t('report.readingTime'),
        minutes: (minutes) => t('report.minutes', { minutes }),
        note: t('report.note'),
      },
    });

    downloadText(report, `${safeBaseName(source.label)}-word-count.txt`);
  }

  if (stage === 'working') {
    const percent = Math.round(progress * 100);
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
      >
        <Spinner />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{t('workingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('workingHint')}</p>

        <div
          role="progressbar"
          aria-label={t('workingTitle')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mx-auto mt-6 h-2 w-full max-w-md overflow-hidden rounded-full bg-surface-strong"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{percent}%</p>

        <button type="button" onClick={cancel} className={buttonClass('secondary', 'mt-6')}>
          {t('cancel')}
        </button>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
        data-testid="word-count-error"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('errorTitle')}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {errorKey ? t(`errors.${errorKey}`) : t('errors.failed')}
        </p>
        <button
          type="button"
          onClick={() => {
            if (retryTo === 'options') {
              setErrorKey(null);
              setStage('options');
            } else {
              reset();
            }
          }}
          className={buttonClass('secondary', 'mt-5')}
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  if (stage === 'done' && result && source) {
    const counts = selectedCounts(result, options);

    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
        data-testid="word-count-done"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('doneTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {source.label} · {formatBytes(source.size, locale)}
        </p>

        <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {counts.map(({ key, value }) => (
            <div
              key={key}
              data-testid={`stat-${key}`}
              className="rounded-control border border-border bg-surface p-4"
            >
              <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t(`options.${key}`)}
              </dt>
              <dd className="mt-1 text-2xl font-semibold text-foreground">
                {numberFormat.format(value)}
              </dd>
            </div>
          ))}
        </dl>

        {options.words ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {t('readingTime', { minutes: readingMinutes(result.words) })}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={downloadReport} className={buttonClass('primary')}>
            {t('download')}
          </button>
          <button type="button" onClick={reset} className={buttonClass('secondary')}>
            {t('startOver')}
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'options' && source) {
    const previewCounts = preview ? selectedCounts(preview, options) : null;

    return (
      <div>
        <div className="rounded-card border border-border bg-card p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t('sourceLabel')}
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-foreground">{source.label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatBytes(source.size, locale)}
              </p>
            </div>
            <button type="button" onClick={reset} className={buttonClass('secondary')}>
              {t('chooseAnother')}
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <section aria-labelledby="wc-options-heading">
            <h2 id="wc-options-heading" className="text-base font-semibold text-foreground">
              {t('optionsTitle')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('optionsHint')}</p>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {optionKeys.map((key) => (
                <label
                  key={key}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors has-[:checked]:border-primary has-[:checked]:bg-sea-100/50 dark:has-[:checked]:bg-sea-950/50"
                >
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={() => toggleOption(key)}
                    className="size-4 accent-primary"
                  />
                  {t(`options.${key}`)}
                </label>
              ))}
            </div>

            {selected === 0 ? (
              <p className="mt-3 text-sm font-medium text-danger">{t('needOption')}</p>
            ) : null}

            <button
              type="button"
              onClick={run}
              disabled={selected === 0}
              className={buttonClass('primary', 'mt-5 w-full sm:w-auto')}
            >
              {t('run')}
            </button>
          </section>

          <section
            aria-labelledby="wc-preview-heading"
            className="rounded-card border border-border bg-surface p-5"
          >
            <h2 id="wc-preview-heading" className="text-base font-semibold text-foreground">
              {t('previewTitle')}
            </h2>
            {previewCounts ? (
              <dl className="mt-4 grid grid-cols-2 gap-3">
                {previewCounts.map(({ key, value }) => (
                  <div key={key}>
                    <dt className="text-xs text-muted-foreground">{t(`options.${key}`)}</dt>
                    <dd className="mt-0.5 text-xl font-semibold text-foreground">
                      {numberFormat.format(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {t('previewTooLarge')}
              </p>
            )}
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{t('previewHint')}</p>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div>
      <FileDrop
        accept={ACCEPT}
        onFile={handleFile}
        title={t('dropTitle')}
        hint={t('dropHint')}
        buttonLabel={t('chooseFile')}
        activeLabel={t('dropActive')}
      />
      <p className="mt-2 text-center text-xs text-muted-foreground">{t('privacy')}</p>

      <div className="mt-8 flex items-center gap-3">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t('orPaste')}
        </span>
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </div>

      <div className="mt-4">
        <label htmlFor="wc-paste" className="text-sm font-medium text-foreground">
          {t('pasteLabel')}
        </label>
        <textarea
          id="wc-paste"
          value={pasteValue}
          onChange={(event) => setPasteValue(event.target.value)}
          rows={6}
          placeholder={t('pastePlaceholder')}
          className="mt-1.5 w-full rounded-control border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={usePaste}
            disabled={!pasteValue.trim()}
            className={buttonClass('secondary')}
          >
            {t('usePaste')}
          </button>
        </div>
      </div>
    </div>
  );
}

function isTextFile(file: File): boolean {
  if (file.type.startsWith('text/')) return true;
  if (file.type === 'application/json') return true;
  return /\.(txt|md|markdown|csv|json|log|tsv)$/i.test(file.name);
}

function formatBytes(bytes: number, locale: string): string {
  if (bytes < 1024) return `${new Intl.NumberFormat(locale).format(bytes)} B`;
  const units = ['KB', 'MB'] as const;
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  return `${formatted} ${units[unitIndex] ?? 'MB'}`;
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary"
    />
  );
}
