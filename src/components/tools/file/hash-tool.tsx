'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadText } from '@/lib/download';
import { runDataJob } from '@/tools/data/client';
import { HASH_ALGORITHMS, type HashAlgorithm } from '@/tools/data/hash';
import type { DataOperation } from '@/tools/data/protocol';
import { toToolError, type ToolErrorCode } from '@/tools/tool-error';
import { Field, selectClass } from '../pdf/pdf-fields';
import { FileDrop } from '../file-drop';

type Mode = 'text' | 'file';
type Stage = 'input' | 'working' | 'done' | 'error';

const MAX_HASH_BYTES = 100 * 1024 * 1024;

export function HashTool() {
  const t = useTranslations('FileTools.hash');
  const errors = useTranslations('FileTools.errors');
  const locale = useLocale();
  const [mode, setMode] = useState<Mode>('text');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>('SHA-256');
  const [stage, setStage] = useState<Stage>('input');
  const [progress, setProgress] = useState(0);
  const [hash, setHash] = useState('');
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const hasSource = mode === 'text' ? text.length > 0 : file !== null;

  async function run() {
    if (!hasSource) return;
    if (mode === 'file' && file && file.size > MAX_HASH_BYTES) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }
    if (mode === 'text' && new TextEncoder().encode(text).byteLength > MAX_HASH_BYTES) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }
    setStage('working');
    setProgress(0.05);
    setCopied(false);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let operation: DataOperation;
      if (mode === 'file' && file) {
        operation = {
          kind: 'hash-bytes',
          algorithm,
          bytes: await file.arrayBuffer(),
        };
      } else {
        operation = { kind: 'hash', algorithm, text };
      }
      const outputs = await runDataJob(operation, {
        signal: controller.signal,
        onProgress: (value) => {
          if (!controller.signal.aborted) setProgress(Math.max(0.05, Math.min(1, value)));
        },
      });
      if (!mountedRef.current || controller.signal.aborted) return;
      const output = outputs[0];
      setHash(output ? new TextDecoder().decode(output.bytes) : '');
      setProgress(1);
      setStage('done');
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setErrorCode(toToolError(error).code);
      setStage('error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function copyHash() {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      window.setTimeout(() => {
        if (mountedRef.current) setCopied(false);
      }, 1600);
    } catch {
      setCopied(false);
    }
  }

  if (stage === 'working') {
    const percent = Math.round(progress * 100);
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
        data-testid="hash-working"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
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
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <button
          type="button"
          onClick={() => {
            abortRef.current?.abort();
            abortRef.current = null;
            setStage('input');
          }}
          className={buttonClass('secondary', 'mt-6')}
        >
          {t('cancel')}
        </button>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        data-testid="hash-error"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('errorTitle')}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{errors(errorCode)}</p>
        <button
          type="button"
          onClick={() => setStage('input')}
          className={buttonClass('secondary', 'mt-5')}
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  if (stage === 'done') {
    return (
      <div
        role="status"
        data-testid="hash-done"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('doneTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('doneHint', { algorithm })}</p>
        <code className="mt-4 block overflow-x-auto rounded-control border border-border bg-background p-3 font-mono text-sm break-all text-foreground">
          {hash}
        </code>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={copyHash} className={buttonClass('secondary')}>
            {copied ? t('copied') : t('copy')}
          </button>
          <button
            type="button"
            onClick={() =>
              downloadText(hash, `hash-${algorithm.toLowerCase()}.txt`, 'text/plain;charset=utf-8')
            }
            className={buttonClass('primary')}
          >
            {t('download')}
          </button>
          <button
            type="button"
            onClick={() => {
              setStage('input');
              setHash('');
            }}
            className={buttonClass('secondary')}
          >
            {t('startOver')}
          </button>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          {mode === 'file' && file ? file.name : t('textSource')} · {algorithm}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="rounded-card border border-border bg-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">{t('inputLabel')}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('inputHint')}</p>

        <div
          role="tablist"
          aria-label={t('sourceLabel')}
          className="mt-4 inline-flex rounded-control border border-border bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'text'}
            onClick={() => setMode('text')}
            className={`min-h-11 rounded-[3px] px-3 text-sm font-semibold ${
              mode === 'text' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            {t('textTab')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'file'}
            onClick={() => setMode('file')}
            className={`min-h-11 rounded-[3px] px-3 text-sm font-semibold ${
              mode === 'file' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            {t('fileTab')}
          </button>
        </div>

        {mode === 'text' ? (
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('textPlaceholder')}
            dir="auto"
            spellCheck={false}
            className="mt-4 block min-h-40 w-full resize-y rounded-control border border-border bg-background p-3 font-mono text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
          />
        ) : file ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{file.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(file.size, locale)}</p>
            </div>
            <button
              type="button"
              onClick={() => setFile(null)}
              className={buttonClass('secondary', 'min-h-9 px-3 py-1.5 text-sm')}
            >
              {t('removeFile')}
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <FileDrop
              accept=""
              onFile={setFile}
              title={t('dropTitle')}
              hint={t('dropHint')}
              buttonLabel={t('chooseFile')}
              activeLabel={t('dropActive')}
            />
          </div>
        )}

        <div className="mt-5 max-w-xs">
          <Field id="hash-algorithm" label={t('algorithm')} hint={t('algorithmHint')}>
            <select
              id="hash-algorithm"
              value={algorithm}
              onChange={(event) => setAlgorithm(event.target.value as HashAlgorithm)}
              className={selectClass}
            >
              {HASH_ALGORITHMS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <button
          type="button"
          onClick={() => void run()}
          disabled={!hasSource}
          className={buttonClass('primary', 'mt-5')}
          data-testid="hash-run"
        >
          {t('runLabel')}
        </button>
      </div>
    </div>
  );
}

function formatBytes(bytes: number, locale: string): string {
  if (bytes < 1024) return `${new Intl.NumberFormat(locale).format(bytes)} B`;
  const units = ['KB', 'MB', 'GB'] as const;
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} ${
    units[index] ?? 'GB'
  }`;
}
