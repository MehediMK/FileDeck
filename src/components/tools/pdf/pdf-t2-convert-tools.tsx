'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadBlob, safeBaseName } from '@/lib/download';
import { inspectPdfFile, runPdfJob } from '@/lib/pdf-job';
import { runImageJob } from '@/lib/image-job';
import { rasterizePdf } from '@/lib/pdf-render';
import {
  htmlToBlocks,
  markdownToBlocks,
  textToBlocks,
  DOC_MAX_INPUT_CHARS,
  type DocBlock,
  type DocSource,
} from '@/tools/pdf/document-blocks';
import { ToolError, toToolError, type ToolErrorCode } from '@/tools/tool-error';
import { Field, Toggle, inputClass, selectClass } from './pdf-fields';

const MIN_WORKING_MS = 250;
const MAX_SCAN_FILES = 30;

function parseBlocks(source: DocSource, text: string): DocBlock[] {
  if (source === 'markdown') return markdownToBlocks(text);
  if (source === 'html') return htmlToBlocks(text);
  return textToBlocks(text);
}

type Stage = 'input' | 'working' | 'done' | 'error';

type DocOptions = { pageSize: 'a4' | 'letter'; margin: number; fontSize: number };

/** Shared workbench for Markdown / plain text / HTML to PDF (phase 7). */
function DocToPdfBase({ source, accept }: { source: DocSource; accept: string }) {
  const t = useTranslations(
    `PdfTools.${source === 'markdown' ? 'mdToPdf' : source === 'html' ? 'htmlToPdf' : 'txtToPdf'}`,
  );
  const commonT = useTranslations('FileTools.workbench');
  const errorsT = useTranslations('FileTools.errors');
  const [stage, setStage] = useState<Stage>('input');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [options, setOptions] = useState<DocOptions>({ pageSize: 'a4', margin: 56, fontSize: 12 });
  const [optionError, setOptionError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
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
    setResult(null);
    setErrorCode('failed');
    setProgress(0);
    setOptionError(null);
  }

  async function loadFile(file: File) {
    if (file.size > 2 * 1024 * 1024) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }
    setIsReading(true);
    try {
      const content = (await file.text()).replace(/^\uFEFF/, '');
      if (!mountedRef.current) return;
      setText(content);
      setFileName(file.name);
      setErrorCode('failed');
    } catch {
      if (!mountedRef.current) return;
      setErrorCode('failed');
      setStage('error');
    } finally {
      if (mountedRef.current) setIsReading(false);
    }
  }

  function updateOptions(patch: Partial<DocOptions>) {
    setOptions((current) => ({ ...current, ...patch }));
    setOptionError(null);
  }

  async function run() {
    if (!text.trim()) return;
    if (text.length > DOC_MAX_INPUT_CHARS) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }
    let blocks: DocBlock[];
    try {
      blocks = parseBlocks(source, text);
    } catch (error) {
      setOptionError(
        error instanceof ToolError && error.code === 'empty'
          ? pagesInvalidMessage()
          : t('sourceEmpty'),
      );
      return;
    }
    if (blocks.length === 0) {
      setOptionError(t('sourceEmpty'));
      return;
    }

    setStage('working');
    setProgress(0.04);
    const controller = new AbortController();
    abortRef.current = controller;
    const minimum = new Promise<void>((resolve) => window.setTimeout(resolve, MIN_WORKING_MS));
    try {
      const textFile = new File([text], fileName ?? fallbackName(source), {
        type: 'text/plain;charset=utf-8',
      });
      const outputs = await runPdfJob(
        {
          kind: 'doc-to-pdf',
          blocks,
          options: {
            pageSize: options.pageSize,
            margin: Math.min(120, Math.max(0, Math.round(options.margin))),
            fontSize: Math.min(28, Math.max(8, Math.round(options.fontSize))),
          },
        },
        [{ name: textFile.name, file: textFile }],
        (value) => {
          if (!controller.signal.aborted) setProgress(Math.max(0.04, Math.min(0.9, value)));
        },
        controller.signal,
      );
      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;
      const output = outputs[0];
      if (!output) throw new ToolError('emptyOutput');
      setResult(output);
      setProgress(1);
      setStage('done');
    } catch (error) {
      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function pagesInvalidMessage(): string {
    return t('sourceEmpty');
  }

  if (stage === 'working') {
    const percent = Math.round(progress * 100);
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
        data-testid="pdf-working"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{commonT('workingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{commonT('workingHint')}</p>
        <div
          role="progressbar"
          aria-label={commonT('workingTitle')}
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
          {commonT('cancel')}
        </button>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
        data-testid="pdf-error"
      >
        <h2 className="text-lg font-semibold text-foreground">{commonT('errorTitle')}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {errorsT(errorCode)}
        </p>
        <button
          type="button"
          onClick={() => {
            setStage('input');
            setErrorCode('failed');
          }}
          className={buttonClass('secondary', 'mt-5')}
        >
          {commonT('retry')}
        </button>
      </div>
    );
  }

  if (stage === 'done' && result) {
    return (
      <div
        role="status"
        data-testid="pdf-done"
        className="rounded-card border border-border bg-card p-5 sm:p-6"
      >
        <h2 className="text-lg font-semibold text-foreground">{commonT('doneTitle')}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('doneNote')}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadBlob(result.blob, result.name)}
            className={buttonClass('primary')}
            data-testid="pdf-download"
          >
            {commonT('download')}
          </button>
          <button
            type="button"
            onClick={() => setStage('input')}
            className={buttonClass('secondary')}
          >
            {commonT('edit')}
          </button>
          <button type="button" onClick={reset} className={buttonClass('secondary')}>
            {commonT('startOver')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6" data-testid="doc-to-pdf-input">
      <div className="flex h-14 items-center justify-between rounded-card border border-border bg-card px-5">
        <p className="truncate text-sm text-muted-foreground">{fileName ?? t('inputHint')}</p>
        {fileName && (
          <button
            type="button"
            onClick={reset}
            className="ml-3 shrink-0 text-sm font-medium text-primary hover:underline"
          >
            {commonT('startOver')}
          </button>
        )}
      </div>

      <input
        ref={pickerRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void loadFile(file);
          event.target.value = '';
        }}
      />
      <div>
        <button
          type="button"
          onClick={() => pickerRef.current?.click()}
          disabled={isReading}
          className={buttonClass('secondary')}
        >
          {t('chooseFile')}
        </button>
      </div>

      <div>
        <label htmlFor="doc-to-pdf-text" className="block text-sm font-medium text-foreground">
          {t('inputLabel')}
        </label>
        <textarea
          id="doc-to-pdf-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={12}
          placeholder={t('placeholder')}
          className={`${inputClass} mt-2 font-mono text-xs`}
        />
        <p className="mt-1 text-xs text-muted-foreground">
          {commonT('charCount', { count: text.length, max: DOC_MAX_INPUT_CHARS })}
        </p>
      </div>

      <fieldset className="rounded-card border border-border bg-card p-4">
        <legend className="px-1 text-sm font-semibold text-foreground">{t('optionsTitle')}</legend>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          <Field id="doc-page-size" label={t('sheetLabel')}>
            <select
              id="doc-page-size"
              value={options.pageSize}
              onChange={(event) =>
                updateOptions({ pageSize: event.target.value as 'a4' | 'letter' })
              }
              className={selectClass}
            >
              <option value="a4">{t('sheet.a4')}</option>
              <option value="letter">{t('sheet.letter')}</option>
            </select>
          </Field>
          <Field id="doc-margin" label={t('marginLabel')} hint={t('marginHint')}>
            <input
              id="doc-margin"
              type="number"
              min={0}
              max={120}
              value={options.margin}
              onChange={(event) => updateOptions({ margin: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>
          <Field id="doc-font-size" label={t('fontSizeLabel')}>
            <input
              id="doc-font-size"
              type="number"
              min={8}
              max={28}
              value={options.fontSize}
              onChange={(event) => updateOptions({ fontSize: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>
        </div>
      </fieldset>

      {optionError && (
        <p role="alert" className="text-sm text-danger">
          {optionError}
        </p>
      )}

      <button
        type="button"
        onClick={() => void run()}
        disabled={!text.trim()}
        className={buttonClass('primary')}
        data-testid="doc-to-pdf-run"
      >
        {t('run')}
      </button>
      <p className="text-xs text-muted-foreground">{t('note')}</p>
    </div>
  );
}

function fallbackName(source: DocSource): string {
  return source === 'markdown' ? 'notes.md' : source === 'html' ? 'page.html' : 'document.txt';
}

export function MarkdownToPdfTool() {
  return <DocToPdfBase source="markdown" accept=".md,.markdown,.txt,text/markdown,text/plain" />;
}

export function TextToPdfTool() {
  return <DocToPdfBase source="text" accept=".txt,text/plain" />;
}

export function HtmlToPdfTool() {
  return <DocToPdfBase source="html" accept=".html,.htm,.txt,text/html,text/plain" />;
}

// ---------------------------------------------------------------------------
// Scan to PDF: photo enhancement + image → PDF assembly, all local
// ---------------------------------------------------------------------------

export function ScanToPdfTool() {
  const t = useTranslations('PdfTools.scanToPdf');
  const commonT = useTranslations('FileTools.workbench');
  const errorsT = useTranslations('FileTools.errors');

  const [stage, setStage] = useState<Stage>('input');
  const [files, setFiles] = useState<File[]>([]);
  const [enhance, setEnhance] = useState(true);
  const [pageSize, setPageSize] = useState<'fit' | 'a4'>('a4');
  const [margin, setMargin] = useState(24);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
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
    setFiles([]);
    setResult(null);
    setErrorCode('failed');
    setProgress(0);
  }

  async function run() {
    if (files.length === 0) return;
    setStage('working');
    setProgress(0.05);
    const controller = new AbortController();
    abortRef.current = controller;
    const minimum = new Promise<void>((resolve) => window.setTimeout(resolve, MIN_WORKING_MS));
    try {
      const prepared: File[] = [];
      for (const [index, file] of files.entries()) {
        if (controller.signal.aborted) return;
        const enhanced = await runImageJob(
          file,
          enhance
            ? {
                kind: 'edit-effects',
                grayscale: true,
                sepia: false,
                invert: false,
                brightness: 1.15,
                contrast: 1.3,
                saturation: 1,
                format: 'jpeg',
                quality: 0.85,
              }
            : { kind: 'convert', format: 'jpeg', quality: 0.85 },
          (value) => {
            if (!controller.signal.aborted) {
              setProgress(((index + value) / files.length) * 0.7);
            }
          },
          controller.signal,
        );
        prepared.push(
          new File([enhanced.blob], `${safeBaseName(file.name)}-scan.jpg`, { type: 'image/jpeg' }),
        );
        if (!controller.signal.aborted) setProgress(((index + 1) / files.length) * 0.7);
      }

      const outputs = await runPdfJob(
        { kind: 'jpg-to-pdf', pageSize, margin },
        prepared.map((file) => ({ name: file.name, file })),
        (value) => {
          if (!controller.signal.aborted) setProgress(0.7 + value * 0.28);
        },
        controller.signal,
      );
      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;
      const output = outputs[0];
      if (!output) throw new ToolError('failed');
      setResult(output);
      setProgress(1);
      setStage('done');
    } catch (error) {
      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  if (stage === 'working') {
    const percent = Math.round(progress * 100);
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
        data-testid="pdf-working"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{commonT('workingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{commonT('workingHint')}</p>
        <div
          role="progressbar"
          aria-label={commonT('workingTitle')}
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
          {commonT('cancel')}
        </button>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
        data-testid="pdf-error"
      >
        <h2 className="text-lg font-semibold text-foreground">{commonT('errorTitle')}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {errorsT(errorCode)}
        </p>
        <button
          type="button"
          onClick={() => setStage('input')}
          className={buttonClass('secondary', 'mt-5')}
        >
          {commonT('retry')}
        </button>
      </div>
    );
  }

  if (stage === 'done' && result) {
    return (
      <div
        role="status"
        data-testid="pdf-done"
        className="rounded-card border border-border bg-card p-5 sm:p-6"
      >
        <h2 className="text-lg font-semibold text-foreground">{commonT('doneTitle')}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('doneNote')}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadBlob(result.blob, result.name)}
            className={buttonClass('primary')}
            data-testid="pdf-download"
          >
            {commonT('download')}
          </button>
          <button type="button" onClick={reset} className={buttonClass('secondary')}>
            {commonT('startOver')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6" data-testid="scan-to-pdf-input">
      <input
        ref={pickerRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []).slice(0, MAX_SCAN_FILES);
          event.target.value = '';
          setFiles(picked);
        }}
      />
      <div className="rounded-card border border-dashed border-border bg-card p-5 text-center">
        <h2 className="text-base font-semibold text-foreground">{t('dropTitle')}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{t('dropHint')}</p>
        <button
          type="button"
          onClick={() => pickerRef.current?.click()}
          className={buttonClass('secondary', 'mt-4')}
        >
          {t('chooseFile')}
        </button>
        {files.length > 0 && (
          <ul className="mx-auto mt-4 grid max-w-lg gap-1 text-left">
            {files.map((file, index) => (
              <li
                key={`${file.name}-${index}`}
                className="flex items-center justify-between gap-3 rounded-control bg-surface px-3 py-2 text-sm"
              >
                <span className="truncate">
                  {index + 1}. {file.name}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFiles((current) => current.filter((_item, position) => position !== index))
                  }
                  className="text-xs font-medium text-danger hover:underline"
                >
                  {t('remove')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="scan-enhance" label={t('enhanceLabel')} hint={t('enhanceHint')}>
          <Toggle
            checked={enhance}
            onChange={setEnhance}
            label={enhance ? t('enhanceOn') : t('enhanceOff')}
          />
        </Field>
        <Field id="scan-page-size" label={t('sheetLabel')}>
          <select
            id="scan-page-size"
            value={pageSize}
            onChange={(event) => setPageSize(event.target.value as 'fit' | 'a4')}
            className={selectClass}
          >
            <option value="a4">{t('sheet.a4')}</option>
            <option value="fit">{t('sheet.fit')}</option>
          </select>
        </Field>
        <Field id="scan-margin" label={t('marginLabel')}>
          <input
            id="scan-margin"
            type="number"
            min={0}
            max={120}
            value={margin}
            onChange={(event) => setMargin(Number(event.target.value))}
            className={inputClass}
          />
        </Field>
      </div>

      <button
        type="button"
        onClick={() => void run()}
        disabled={files.length === 0}
        className={buttonClass('primary')}
        data-testid="scan-to-pdf-run"
      >
        {t('run')}
      </button>
      <p className="text-xs text-muted-foreground">{t('note')}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Workflows: chained PDF steps, orchestrated in the browser
// ---------------------------------------------------------------------------

async function asPdfFile(blob: Blob, name: string): Promise<File> {
  return new File([blob], name, { type: 'application/pdf' });
}

export function WorkflowTool() {
  const t = useTranslations('PdfTools.workflow');
  const commonT = useTranslations('FileTools.workbench');
  const errorsT = useTranslations('FileTools.errors');

  const [stage, setStage] = useState<Stage>('input');
  const [input, setInput] = useState<{ file: File; pageCount: number } | null>(null);
  const [steps, setSteps] = useState<{
    grayscale: boolean;
    pageNumbers: boolean;
    lightCompress: boolean;
  }>({
    grayscale: false,
    pageNumbers: true,
    lightCompress: false,
  });
  const [stepLabel, setStepLabel] = useState('');
  const [optionError, setOptionError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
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
    setInput(null);
    setResult(null);
    setErrorCode('failed');
    setProgress(0);
    setOptionError(null);
  }

  async function chooseFile(file: File) {
    setIsReading(true);
    try {
      const info = await inspectPdfFile(file);
      if (!mountedRef.current) return;
      if (info.encrypted) {
        setErrorCode('encrypted');
        setStage('error');
        return;
      }
      setInput({ file, pageCount: info.pageCount });
      setOptionError(null);
      setErrorCode('failed');
    } catch {
      if (!mountedRef.current) return;
      setErrorCode('invalidPdf');
      setStage('error');
    } finally {
      if (mountedRef.current) setIsReading(false);
    }
  }

  function updateStep(
    patch: Partial<{ grayscale: boolean; pageNumbers: boolean; lightCompress: boolean }>,
  ) {
    setSteps((current) => ({ ...current, ...patch }));
    setOptionError(null);
  }

  async function run() {
    if (!input) return;
    if (!steps.grayscale && !steps.pageNumbers && !steps.lightCompress) {
      setOptionError(t('chooseStep'));
      return;
    }

    setStage('working');
    setProgress(0.03);
    const controller = new AbortController();
    abortRef.current = controller;
    const minimum = new Promise<void>((resolve) => window.setTimeout(resolve, MIN_WORKING_MS));
    const report = (value: number, ceiling: number) => {
      if (!controller.signal.aborted) setProgress(Math.min(ceiling, Math.max(0.03, value)));
    };

    try {
      let current = input.file;
      const base = safeBaseName(input.file.name);
      const pageCount = Math.max(1, input.pageCount);

      if (steps.grayscale) {
        setStepLabel(t('step.grayscale'));
        const rasterized = await rasterizePdf(
          current,
          {
            pages: Array.from({ length: pageCount }, (_value, index) => index + 1),
            dpi: 120,
            quality: 0.72,
            grayscale: true,
          },
          (value) => report(0.03 + value * 0.55, 0.6),
          controller.signal,
        );
        current = await asPdfFile(rasterized.blob, `${base}-gray.pdf`);
      }

      if (steps.pageNumbers) {
        setStepLabel(t('step.pageNumbers'));
        const outputs = await runPdfJob(
          {
            kind: 'page-numbers',
            pages: `1-${pageCount}`,
            position: 'bottom-right',
            start: 1,
            format: 'number-of-total',
            fontSize: 11,
            margin: 28,
          },
          [{ name: current.name, file: current }],
          (value) => report(0.6 + value * 0.15, 0.78),
          controller.signal,
        );
        const output = outputs[0];
        if (!output) throw new ToolError('failed');
        current = await asPdfFile(output.blob, output.name);
      }

      if (steps.lightCompress) {
        setStepLabel(t('step.lightCompress'));
        const outputs = await runPdfJob(
          { kind: 'compress-safe' },
          [{ name: current.name, file: current }],
          (value) => report(0.78 + value * 0.2, 1),
          controller.signal,
        );
        const output = outputs[0];
        if (!output) throw new ToolError('failed');
        current = await asPdfFile(output.blob, output.name);
      }

      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;
      setResult({ name: `${base}-workflow.pdf`, blob: current });
      setProgress(1);
      setStage('done');
    } catch (error) {
      await minimum;
      if (!mountedRef.current || controller.signal.aborted) return;
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  if (stage === 'working') {
    const percent = Math.round(progress * 100);
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
        data-testid="pdf-working"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{commonT('workingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{stepLabel}</p>
        <div
          role="progressbar"
          aria-label={commonT('workingTitle')}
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
          {commonT('cancel')}
        </button>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
        data-testid="pdf-error"
      >
        <h2 className="text-lg font-semibold text-foreground">{commonT('errorTitle')}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {errorsT(errorCode)}
        </p>
        <button
          type="button"
          onClick={() => {
            setStage('input');
            setErrorCode('failed');
          }}
          className={buttonClass('secondary', 'mt-5')}
        >
          {commonT('retry')}
        </button>
      </div>
    );
  }

  if (stage === 'done' && result) {
    return (
      <div
        role="status"
        data-testid="pdf-done"
        className="rounded-card border border-border bg-card p-5 sm:p-6"
      >
        <h2 className="text-lg font-semibold text-foreground">{commonT('doneTitle')}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('doneNote')}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadBlob(result.blob, result.name)}
            className={buttonClass('primary')}
            data-testid="pdf-download"
          >
            {commonT('download')}
          </button>
          <button type="button" onClick={reset} className={buttonClass('secondary')}>
            {commonT('startOver')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6" data-testid="workflow-input">
      <input
        ref={pickerRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          if (picked) void chooseFile(picked);
          event.target.value = '';
        }}
      />
      {!input ? (
        <div className="rounded-card border border-dashed border-border bg-card p-6 text-center">
          <p className="text-sm text-muted-foreground">{t('dropHint')}</p>
          <button
            type="button"
            onClick={() => pickerRef.current?.click()}
            disabled={isReading}
            className={buttonClass('secondary', 'mt-4')}
          >
            {t('chooseFile')}
          </button>
        </div>
      ) : (
        <p className="flex items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          <span className="truncate">
            {input.file.name} · {input.pageCount}p
          </span>
          <button
            type="button"
            onClick={reset}
            className="shrink-0 text-sm font-medium text-primary hover:underline"
          >
            {commonT('startOver')}
          </button>
        </p>
      )}

      <div className="grid gap-3 rounded-card border border-border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground">{t('stepsTitle')}</h3>
        <Toggle
          checked={steps.grayscale}
          onChange={(checked) => updateStep({ grayscale: checked })}
          label={t('stepOption.grayscale')}
        />
        <Toggle
          checked={steps.pageNumbers}
          onChange={(checked) => updateStep({ pageNumbers: checked })}
          label={t('stepOption.pageNumbers')}
        />
        <Toggle
          checked={steps.lightCompress}
          onChange={(checked) => updateStep({ lightCompress: checked })}
          label={t('stepOption.lightCompress')}
        />
      </div>

      {optionError && (
        <p role="alert" className="text-sm text-danger">
          {optionError}
        </p>
      )}

      <button
        type="button"
        onClick={() => void run()}
        disabled={!input}
        className={buttonClass('primary')}
        data-testid="workflow-run"
      >
        {t('run')}
      </button>
      <p className="text-xs text-muted-foreground">{t('note')}</p>
    </div>
  );
}
