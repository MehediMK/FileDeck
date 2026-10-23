'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadBlob } from '@/lib/download';
import { DataJobError, runDataJob } from '@/tools/data/client';
import type { DataOperation, DataOutput } from '@/tools/data/protocol';
import { toToolError, type ToolErrorCode } from '@/tools/tool-error';

const MAX_TEXT_BYTES = 5 * 1024 * 1024;
const MIN_WORKING_MS = 250;

type Stage = 'input' | 'working' | 'done' | 'error';

export type TextWorkbenchRenderContext<O> = {
  options: O;
  updateOptions: (patch: Partial<O>) => void;
};

type TextWorkbenchProps<O> = {
  accept?: string;
  inputLabel: string;
  inputHint: string;
  placeholder: string;
  optionsTitle: string;
  initialOptions: O;
  renderOptions: (context: TextWorkbenchRenderContext<O>) => ReactNode;
  validate?: (text: string, options: O) => string | null;
  runLabel: string;
  makeOperation: (text: string, options: O) => DataOperation;
  doneNote?: string;
  emptyHint?: string;
  sampleText?: string;
};

export function TextWorkbench<O>({
  accept,
  inputLabel,
  inputHint,
  placeholder,
  optionsTitle,
  initialOptions,
  renderOptions,
  validate,
  runLabel,
  makeOperation,
  doneNote,
  emptyHint,
  sampleText,
}: TextWorkbenchProps<O>) {
  const t = useTranslations('FileTools.workbench');
  const errors = useTranslations('FileTools.errors');
  const [stage, setStage] = useState<Stage>('input');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [options, setOptions] = useState<O>(initialOptions);
  const [optionError, setOptionError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [outputs, setOutputs] = useState<DataOutput[]>([]);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const [errorLine, setErrorLine] = useState<{ line?: number; column?: number }>({});
  const [copied, setCopied] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  function reset() {
    abortRef.current?.abort();
    abortRef.current = null;
    setStage('input');
    setText('');
    setFileName(null);
    setOptions(initialOptions);
    setOptionError(null);
    setProgress(0);
    setOutputs([]);
    setErrorCode('failed');
    setErrorLine({});
    setCopied(false);
  }

  async function loadFile(file: File) {
    if (file.size > MAX_TEXT_BYTES) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }
    if (accept && !acceptsFile(file, accept)) {
      setErrorCode('wrongType');
      setStage('error');
      return;
    }
    setIsReading(true);
    setOptionError(null);
    try {
      const content = (await file.text()).replace(/^\uFEFF/, '');
      if (!mountedRef.current) return;
      setText(content);
      setFileName(file.name);
      setStage('input');
      setErrorCode('failed');
    } catch {
      if (!mountedRef.current) return;
      setErrorCode('failed');
      setStage('error');
    } finally {
      if (mountedRef.current) setIsReading(false);
    }
  }

  function updateOptions(patch: Partial<O>) {
    setOptions((current) => ({ ...current, ...patch }));
    setOptionError(null);
  }

  async function run() {
    if (!text.trim()) return;
    if (new TextEncoder().encode(text).byteLength > MAX_TEXT_BYTES) {
      setErrorCode('tooLarge');
      setErrorLine({});
      setStage('error');
      return;
    }
    if (validate) {
      const message = validate(text, options);
      if (message) {
        setOptionError(message);
        return;
      }
    }

    setStage('working');
    setProgress(0.04);
    setOptionError(null);
    setCopied(false);
    const controller = new AbortController();
    abortRef.current = controller;
    const minimum = new Promise<void>((resolve) => {
      window.setTimeout(resolve, MIN_WORKING_MS);
    });

    try {
      const nextOutputs = await runDataJob(makeOperation(text, options), {
        signal: controller.signal,
        onProgress: (value) => {
          if (!controller.signal.aborted) setProgress(Math.max(0.04, Math.min(1, value)));
        },
      });
      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;
      setOutputs(nextOutputs);
      setProgress(1);
      setStage('done');
    } catch (error) {
      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;
      if (error instanceof DataJobError) {
        setErrorCode(error.code);
        setErrorLine({ line: error.line, column: error.column });
      } else {
        setErrorCode(toToolError(error).code);
        setErrorLine({});
      }
      setStage('error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function copyOutput() {
    const output = outputs[0];
    if (!output) return;
    const content = new TextDecoder().decode(output.bytes);
    try {
      await navigator.clipboard.writeText(content);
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
        data-testid="data-working"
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
        className="rounded-card border border-border bg-card p-6 sm:p-8"
        data-testid="data-error"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('errorTitle')}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {errorLine.line
            ? errors('invalidJsonAt', {
                line: errorLine.line,
                column: errorLine.column ?? 1,
              })
            : errors(errorCode)}
        </p>
        <button
          type="button"
          onClick={() => {
            setStage('input');
            setErrorLine({});
          }}
          className={buttonClass('secondary', 'mt-5')}
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  if (stage === 'done') {
    const output = outputs[0];
    const content = output ? new TextDecoder().decode(output.bytes) : '';
    return (
      <div
        role="status"
        data-testid="data-done"
        className="rounded-card border border-border bg-card p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{t('doneTitle')}</h2>
            {doneNote ? (
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{doneNote}</p>
            ) : null}
          </div>
          <span className="rounded-full bg-sea-100 px-2.5 py-1 text-xs font-semibold text-sea-800 dark:bg-sea-950 dark:text-sea-100">
            {t('outputBytes', { count: output?.bytes.byteLength ?? 0 })}
          </span>
        </div>

        <pre className="mt-4 max-h-80 overflow-auto rounded-control border border-border bg-background p-3 text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground">
          {content.length > 20000 ? `${content.slice(0, 20000)}\n…` : content}
        </pre>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyOutput}
            className={buttonClass('secondary')}
            data-testid="data-copy"
          >
            {copied ? t('copied') : t('copy')}
          </button>
          {outputs.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => downloadBlob(new Blob([item.bytes], { type: item.mime }), item.name)}
              className={buttonClass('primary')}
              data-testid="data-download"
            >
              {outputs.length > 1 ? `${t('download')} ${item.name}` : t('download')}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setStage('input')}
            className={buttonClass('secondary')}
          >
            {t('edit')}
          </button>
          <button type="button" onClick={reset} className={buttonClass('secondary')}>
            {t('startOver')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div
        className="rounded-card border border-border bg-card p-5 sm:p-6"
        onDragOver={(event) => {
          if (accept) event.preventDefault();
        }}
        onDrop={(event) => {
          if (!accept) return;
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) void loadFile(file);
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-foreground">{inputLabel}</h2>
          <div className="flex items-center gap-2">
            {isReading ? (
              <span role="status" className="text-xs text-muted-foreground">
                {t('reading')}
              </span>
            ) : null}
            {accept ? (
              <button
                type="button"
                onClick={() => pickerRef.current?.click()}
                disabled={isReading}
                className={buttonClass('secondary', 'min-h-9 px-3 py-1.5 text-sm')}
              >
                {t('loadFile')}
              </button>
            ) : null}
          </div>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{inputHint}</p>

        <label
          htmlFor="text-workbench-input"
          className="mt-4 block text-sm font-medium text-foreground"
        >
          {fileName ?? t('pasteLabel')}
        </label>
        <textarea
          id="text-workbench-input"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setFileName(null);
            setOptionError(null);
          }}
          placeholder={placeholder}
          spellCheck={false}
          dir="auto"
          className="mt-1.5 block min-h-64 w-full resize-y rounded-control border border-border bg-background p-3 font-mono text-sm leading-relaxed text-foreground shadow-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
        />
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{text ? t('characters', { count: text.length }) : emptyHint}</span>
          {sampleText ? (
            <button
              type="button"
              onClick={() => {
                setText(sampleText);
                setFileName(null);
                setOptionError(null);
              }}
              className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline"
            >
              {t('useSample')}
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-4 rounded-card border border-border bg-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">{optionsTitle}</h2>
        <div className="mt-4">{renderOptions({ options, updateOptions })}</div>

        {optionError ? (
          <p
            role="alert"
            className="mt-4 rounded-control border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger"
          >
            {optionError}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={run}
            disabled={!text.trim() || isReading}
            className={buttonClass('primary')}
            data-testid="data-run"
          >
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
        aria-label={t('loadFile')}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void loadFile(file);
        }}
      />
    </div>
  );
}

function acceptsFile(file: File, accept: string): boolean {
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

export { MAX_TEXT_BYTES };
