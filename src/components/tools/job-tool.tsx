'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { CloseIcon, ImageIcon, PdfIcon } from '@/components/icons';
import { downloadBlob } from '@/lib/download';
import type { PdfMetadata } from '@/tools/pdf/operations';
import { ToolError, toToolError, type ToolErrorCode } from '@/tools/tool-error';
import { FileDrop } from './file-drop';

export type JobFileInfo = {
  pageCount?: number;
  width?: number;
  height?: number;
  encrypted?: boolean;
  metadata?: PdfMetadata;
};

export type JobFile = { file: File; info: JobFileInfo };

export type RawJobOutput = { name: string; blob: Blob; text?: string };

type JobOutput = RawJobOutput & { url: string; size: number };

export type JobRunContext = {
  onProgress: (value: number) => void;
  signal: AbortSignal;
};

export type JobOptionsContext<O> = {
  files: JobFile[];
  options: O;
  setOptions: (next: O) => void;
  updateOptions: (patch: Partial<O>) => void;
  pageCount: number;
};

type JobToolProps<O> = {
  accept: string;
  multiple?: boolean;
  maxFiles?: number;
  maxBytes?: number;
  allowEncrypted?: boolean;
  initialOptions: O;
  syncOptions?: (files: JobFile[], current: O) => O;
  inspect: (file: File) => Promise<JobFileInfo>;
  execute: (files: JobFile[], options: O, context: JobRunContext) => Promise<RawJobOutput[]>;
  validate?: (files: JobFile[], options: O) => string | null;
  renderOptions: (context: JobOptionsContext<O>) => ReactNode;
  onFile?: (file: File, info: JobFileInfo) => void;
  onOptionsChange?: (
    files: JobFile[],
    options: O,
    updateOptions: (patch: Partial<O>) => void,
  ) => void;
  dropTitle: string;
  dropHint: string;
  optionsTitle: string;
  runLabel: string;
  previewOutputs?: boolean;
  doneNote?: string | ((options: O) => string);
};

type Stage = 'empty' | 'options' | 'working' | 'done' | 'error';

const MIN_WORKING_MS = 300;

export function JobTool<O>({
  accept,
  multiple = false,
  maxFiles = 20,
  maxBytes = 100 * 1024 * 1024,
  allowEncrypted = false,
  initialOptions,
  syncOptions,
  inspect,
  execute,
  validate,
  renderOptions,
  onFile,
  onOptionsChange,
  dropTitle,
  dropHint,
  optionsTitle,
  runLabel,
  previewOutputs = false,
  doneNote,
}: JobToolProps<O>) {
  const t = useTranslations('JobTool');
  const errors = useTranslations('JobTool.errors');
  const locale = useLocale();
  const [stage, setStage] = useState<Stage>('empty');
  const [files, setFiles] = useState<JobFile[]>([]);
  const [options, setOptionsState] = useState<O>(initialOptions);
  const [progress, setProgress] = useState(0);
  const [outputs, setOutputs] = useState<JobOutput[]>([]);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const [retryTo, setRetryTo] = useState<'empty' | 'options'>('empty');
  const [optionError, setOptionError] = useState<string | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const mountedRef = useRef(true);
  const inspectionRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const urlsRef = useRef<string[]>([]);
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      for (const url of urlsRef.current) URL.revokeObjectURL(url);
    };
  }, []);

  function revokeOutputs() {
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
    urlsRef.current = [];
  }

  function reset() {
    inspectionRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setIsInspecting(false);
    revokeOutputs();
    setFiles([]);
    setOptionsState(initialOptions);
    setOutputs([]);
    setProgress(0);
    setOptionError(null);
    setErrorCode('failed');
    setStage('empty');
  }

  function fail(code: ToolErrorCode, retry: 'empty' | 'options') {
    setErrorCode(code);
    setRetryTo(retry);
    setStage('error');
  }

  function applyFiles(nextFiles: JobFile[]) {
    setFiles(nextFiles);
    setOptionsState((current) => (syncOptions ? syncOptions(nextFiles, current) : current));
  }

  function pickFiles() {
    pickerRef.current?.click();
  }

  async function addFiles(picked: File[]) {
    if (picked.length === 0) return;

    const existing = multiple ? files : [];
    const room = maxFiles - existing.length;
    if (picked.length > room) {
      fail('tooMany', existing.length > 0 ? 'options' : 'empty');
      return;
    }
    if (picked.some((file) => file.size > maxBytes)) {
      fail('tooLarge', existing.length > 0 ? 'options' : 'empty');
      return;
    }
    if (picked.some((file) => !acceptsFile(file, accept))) {
      fail('wrongType', existing.length > 0 ? 'options' : 'empty');
      return;
    }

    const inspection = inspectionRef.current + 1;
    inspectionRef.current = inspection;
    setIsInspecting(true);
    setOptionError(null);

    try {
      const inspected: JobFile[] = [];
      for (const file of picked) {
        const info = await inspect(file);
        if (inspectionRef.current !== inspection) return;
        if (info.encrypted && !allowEncrypted) {
          throw new ToolError('encrypted');
        }
        inspected.push({ file, info });
      }
      if (!mountedRef.current || inspectionRef.current !== inspection) return;
      const nextFiles = [...existing, ...inspected];
      applyFiles(nextFiles);
      // Call onFile callback for the first file if available
      if (onFile && nextFiles.length > 0) {
        onFile(nextFiles[0]!.file, nextFiles[0]!.info);
      }
      setStage('options');
      setErrorCode('failed');
    } catch (error) {
      if (!mountedRef.current || inspectionRef.current !== inspection) return;
      fail(toToolError(error).code, existing.length > 0 ? 'options' : 'empty');
    } finally {
      if (mountedRef.current && inspectionRef.current === inspection) setIsInspecting(false);
    }
  }

  function removeFile(index: number) {
    const nextFiles = files.filter((_, itemIndex) => itemIndex !== index);
    if (nextFiles.length === 0) {
      reset();
      return;
    }
    applyFiles(nextFiles);
  }

  function moveFile(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= files.length) return;
    const nextFiles = [...files];
    const current = nextFiles[index];
    const other = nextFiles[target];
    if (!current || !other) return;
    nextFiles[index] = other;
    nextFiles[target] = current;
    applyFiles(nextFiles);
  }

  function updateOptions(patch: Partial<O>) {
    setOptionsState((current) => {
      const next = { ...current, ...patch };
      setOptionError(null);
      // Use setTimeout to avoid recursion issues
      if (onOptionsChange) {
        setTimeout(() => onOptionsChange(files, next, updateOptions), 0);
      }
      return next;
    });
  }

  async function run() {
    if (validate) {
      const message = validate(files, options);
      if (message) {
        setOptionError(message);
        return;
      }
    }

    setOptionError(null);
    setStage('working');
    setProgress(0.03);
    const controller = new AbortController();
    abortRef.current = controller;
    const minimum = new Promise<void>((resolve) => {
      window.setTimeout(resolve, MIN_WORKING_MS);
    });

    try {
      const raw = await execute(files, options, {
        onProgress: (value) => {
          if (!controller.signal.aborted) {
            setProgress(Math.max(0.03, Math.min(1, value)));
          }
        },
        signal: controller.signal,
      });
      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;

      revokeOutputs();
      const nextOutputs = raw.map((output) => {
        const url = URL.createObjectURL(output.blob);
        urlsRef.current.push(url);
        return { ...output, url, size: output.blob.size };
      });
      setOutputs(nextOutputs);
      setProgress(1);
      setStage('done');
    } catch (error) {
      if (!mountedRef.current || controller.signal.aborted) return;
      fail(toToolError(error).code, 'options');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function cancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setProgress(0);
    setStage('options');
  }

  const pageCount = files[0]?.info.pageCount ?? 0;
  const totalInputSize = files.reduce((sum, entry) => sum + entry.file.size, 0);
  const totalOutputSize = outputs.reduce((sum, output) => sum + output.size, 0);

  if (stage === 'working') {
    const percent = Math.round(progress * 100);
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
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
        data-testid="job-error"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('errorTitle')}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {errors(errorCode)}
        </p>
        <button
          type="button"
          onClick={() => {
            if (retryTo === 'options' && files.length > 0) {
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

  if (stage === 'done') {
    const doneText = typeof doneNote === 'function' ? doneNote(options) : doneNote;
    return (
      <div
        role="status"
        data-testid="job-done"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('doneTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('sizeChange', {
            before: formatBytes(totalInputSize, locale),
            after: formatBytes(totalOutputSize, locale),
          })}
        </p>
        {doneText ? (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{doneText}</p>
        ) : null}

        <ul className="mt-6 grid gap-3">
          {outputs.map((output, index) => (
            <li
              key={output.name}
              className="rounded-control border border-border bg-surface p-3 sm:flex sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                {previewOutputs && output.blob.type.startsWith('image/') && index < 12 ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={output.url}
                    alt=""
                    className="h-16 w-16 shrink-0 rounded-control border border-border object-cover"
                  />
                ) : output.blob.type === 'application/pdf' ? (
                  <PdfIcon className="size-6 shrink-0 text-primary" />
                ) : (
                  <ImageIcon className="size-6 shrink-0 text-primary" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{output.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatBytes(output.size, locale)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => downloadBlob(output.blob, output.name)}
                aria-label={t('downloadFile', { name: output.name })}
                data-testid="job-download"
                className={buttonClass('secondary', 'mt-3 w-full shrink-0 sm:mt-0 sm:w-auto')}
              >
                {t('download')}
              </button>
            </li>
          ))}
        </ul>

        {outputs.length > 1 ? (
          <p className="mt-3 text-xs text-muted-foreground">{t('multipleHint')}</p>
        ) : null}

        {outputs.map((output) =>
          output.text ? (
            <div key={`${output.name}-preview`} className="mt-5">
              <p className="text-sm font-semibold text-foreground">{t('textPreview')}</p>
              <pre className="mt-2 max-h-64 overflow-auto rounded-control border border-border bg-background p-3 text-xs whitespace-pre-wrap text-foreground">
                {output.text.length > 6000 ? `${output.text.slice(0, 6000)}\n…` : output.text}
              </pre>
            </div>
          ) : null,
        )}

        <button type="button" onClick={reset} className={buttonClass('secondary', 'mt-6')}>
          {t('startOver')}
        </button>
      </div>
    );
  }

  if (stage === 'options') {
    return (
      <div className="w-full">
        <div className="rounded-card border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">{t('sourceTitle')}</h2>
            <div className="flex items-center gap-2">
              {isInspecting ? (
                <span role="status" className="text-xs text-muted-foreground">
                  {t('reading')}
                </span>
              ) : null}
              <button
                type="button"
                onClick={pickFiles}
                disabled={isInspecting}
                className="inline-flex min-h-9 items-center rounded-control border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground hover:bg-surface-strong disabled:opacity-60"
              >
                {multiple ? t('addFiles') : t('replaceFile')}
              </button>
            </div>
          </div>

          <ul className="mt-4 grid gap-2">
            {files.map((entry, index) => (
              <li
                key={`${entry.file.name}-${index}`}
                className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface px-3 py-2.5"
              >
                {entry.file.type.startsWith('image/') || entry.info.width ? (
                  <ImageIcon className="size-5 shrink-0 text-primary" />
                ) : (
                  <PdfIcon className="size-5 shrink-0 text-primary" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {entry.file.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatBytes(entry.file.size, locale)}
                    {entry.info.pageCount
                      ? ` · ${t('pages', { count: entry.info.pageCount })}`
                      : null}
                    {entry.info.width && entry.info.height
                      ? ` · ${t('dimensions', {
                          width: entry.info.width,
                          height: entry.info.height,
                        })}`
                      : null}
                    {entry.info.encrypted ? ` · ${t('encrypted')}` : null}
                  </p>
                </div>
                {multiple && files.length > 1 ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveFile(index, -1)}
                      disabled={index === 0}
                      aria-label={t('moveUp', { name: entry.file.name })}
                      className="inline-flex size-9 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-strong hover:text-foreground disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFile(index, 1)}
                      disabled={index === files.length - 1}
                      aria-label={t('moveDown', { name: entry.file.name })}
                      className="inline-flex size-9 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-strong hover:text-foreground disabled:opacity-40"
                    >
                      ↓
                    </button>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => removeFile(index)}
                  aria-label={t('removeFile', { name: entry.file.name })}
                  className="inline-flex size-9 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-strong hover:text-foreground"
                >
                  <CloseIcon className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 rounded-card border border-border bg-card p-5 sm:p-6">
          <h2 className="text-base font-semibold text-foreground">{optionsTitle}</h2>
          <div className="mt-4">
            {renderOptions({
              files,
              options,
              setOptions: (next) => {
                setOptionsState(next);
                setOptionError(null);
              },
              updateOptions,
              pageCount,
            })}
          </div>

          {optionError ? (
            <p
              role="alert"
              className="mt-4 rounded-control border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger"
            >
              {optionError}
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" onClick={run} className={buttonClass('primary')}>
              {runLabel}
            </button>
            <button type="button" onClick={reset} className={buttonClass('secondary')}>
              {t('startOver')}
            </button>
          </div>
        </div>

        <input
          ref={pickerRef}
          type="file"
          accept={accept}
          multiple={multiple}
          aria-label={t('chooseFiles')}
          className="sr-only"
          onChange={(event) => {
            const picked = Array.from(event.target.files ?? []);
            event.target.value = '';
            void addFiles(picked);
          }}
        />
      </div>
    );
  }

  return (
    <div>
      <FileDrop
        accept={accept}
        multiple={multiple}
        onFiles={(picked) => {
          void addFiles(picked);
        }}
        title={dropTitle}
        hint={dropHint}
        buttonLabel={t('chooseFiles')}
        activeLabel={t('dropActive')}
        disabled={isInspecting}
      />
      {isInspecting ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {t('reading')}
        </p>
      ) : null}
    </div>
  );
}

function acceptsFile(file: File, accept: string): boolean {
  if (!accept.trim()) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean)
    .some((token) => {
      if (token.startsWith('.')) return name.endsWith(token);
      return type === token;
    });
}

function formatBytes(bytes: number, locale: string): string {
  if (bytes < 1024) return `${new Intl.NumberFormat(locale).format(bytes)} B`;
  const units = ['KB', 'MB', 'GB'] as const;
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} ${
    units[unitIndex] ?? 'GB'
  }`;
}
