'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadBlob, safeBaseName } from '@/lib/download';
import { runOcrJob, type OcrPageResult } from '@/lib/ocr-job';
import { renderEditorPage } from '@/lib/pdf-editor-render';
import { openPdfBytes, type OpenPdf } from '@/lib/pdf-render';
import { OCR_PAGE_LIMIT, type OcrLanguage } from '@/tools/ocr/protocol';
import { Field, RangeField, selectClass } from '../pdf/pdf-fields';
import { FileDrop } from '../file-drop';
import { parsePageSelection } from '@/tools/pdf/page-ranges';
import { ToolError, toToolError, type ToolErrorCode } from '@/tools/tool-error';

type Stage = 'input' | 'working' | 'done' | 'error';

const MAX_OCR_IMAGE_BYTES = 15 * 1024 * 1024;

function OcrWorking({
  percent,
  page,
  total,
  onCancel,
}: {
  percent: number;
  page: number;
  total: number;
  onCancel: () => void;
}) {
  const t = useTranslations('FileTools.workbench');
  return (
    <div
      role="status"
      className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
      data-testid="ocr-working"
    >
      <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
      <h2 className="mt-4 text-lg font-semibold text-foreground">{t('workingTitle')}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {t('pageOf', { page: Math.min(page + 1, total), total })}
      </p>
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
        onClick={onCancel}
        className={buttonClass('secondary', 'mt-5')}
        data-testid="ocr-cancel"
      >
        {t('cancel')}
      </button>
    </div>
  );
}

function OcrDone({
  pages,
  outputName,
  onReset,
}: {
  pages: OcrPageResult[];
  outputName: string;
  onReset: () => void;
}) {
  const t = useTranslations('PdfTools.ocr');
  const commonT = useTranslations('FileTools.workbench');
  const [copied, setCopied] = useState(false);
  const text = pages.map((page, index) => `## ${index + 1}\n\n${page.text}`).join('\n\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      role="status"
      data-testid="ocr-done"
      className="rounded-card border border-border bg-card p-5 sm:p-6"
    >
      <h2 className="text-lg font-semibold text-foreground">{commonT('doneTitle')}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('doneNote')}</p>
      <pre className="mt-4 max-h-80 overflow-auto rounded-control border border-border bg-background p-3 text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground">
        {text.length > 20000 ? `${text.slice(0, 20000)}\n…` : text}
      </pre>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void copy()}
          className={buttonClass('secondary')}
          data-testid="ocr-copy"
        >
          {copied ? commonT('copied') : commonT('copy')}
        </button>
        <button
          type="button"
          onClick={() => downloadBlob(blob, outputName)}
          className={buttonClass('primary')}
          data-testid="ocr-download"
        >
          {commonT('download')}
        </button>
        <button type="button" onClick={onReset} className={buttonClass('secondary')}>
          {commonT('startOver')}
        </button>
      </div>
    </div>
  );
}

function OcrError({ code, onReset }: { code: ToolErrorCode; onReset: () => void }) {
  const commonT = useTranslations('FileTools.workbench');
  const errorsT = useTranslations('FileTools.errors');
  return (
    <div
      role="alert"
      className="rounded-card border border-border bg-card p-6 sm:p-8"
      data-testid="ocr-error"
    >
      <h2 className="text-lg font-semibold text-foreground">{commonT('errorTitle')}</h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{errorsT(code)}</p>
      <button type="button" onClick={onReset} className={buttonClass('secondary', 'mt-5')}>
        {commonT('retry')}
      </button>
    </div>
  );
}

export function PdfOcrTool() {
  const t = useTranslations('PdfTools.ocr');
  const [stage, setStage] = useState<Stage>('input');
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [language, setLanguage] = useState<OcrLanguage>('eng');
  const [dpi, setDpi] = useState(120);
  const [pages, setPages] = useState('1');
  const [page, setPage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<OcrPageResult[] | null>(null);
  const [outputName, setOutputName] = useState('ocr.txt');
  const [optionError, setOptionError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const mountedRef = useRef(true);
  const openRef = useRef<OpenPdf | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      ocrAbortRef.current?.abort();
      void openRef.current?.destroy();
      openRef.current = null;
    };
  }, []);

  function reset() {
    ocrAbortRef.current?.abort();
    ocrAbortRef.current = null;
    openRef.current?.destroy();
    openRef.current = null;
    setStage('input');
    setFile(null);
    setResults(null);
    setErrorCode('failed');
    setPage(0);
    setProgress(0);
    setOptionError(null);
  }

  async function chooseFile(next: File) {
    if (next.size > 100 * 1024 * 1024) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }
    try {
      const opened = await openPdfBytes(new Uint8Array(await next.arrayBuffer()));
      if (!mountedRef.current) {
        await opened.destroy();
        return;
      }
      openRef.current?.destroy();
      openRef.current = opened;
      setFile(next);
      setPageCount(opened.pdf.numPages);
      setPages(`1-${opened.pdf.numPages}`);
      setErrorCode('failed');
    } catch {
      if (!mountedRef.current) return;
      setErrorCode('invalidPdf');
      setStage('error');
    } finally {
      /* read finished */
    }
  }

  async function run() {
    const opened = openRef.current;
    if (!file || !opened) return;
    const selected = (() => {
      try {
        const parsed = parsePageSelection(pages, pageCount);
        return parsed.slice(0, OCR_PAGE_LIMIT);
      } catch {
        return null;
      }
    })();
    if (!selected || selected.length === 0) {
      setOptionError(t('invalidPages', { max: Math.max(1, pageCount) }));
      return;
    }

    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setStage('working');
    setPage(0);
    setProgress(0.02);
    try {
      const images: { name: string; file: File }[] = [];
      for (const [index, pageNumber] of selected.entries()) {
        if (controller.signal.aborted) return;
        const canvas = document.createElement('canvas');
        await renderEditorPage(opened.pdf, pageNumber, canvas, Math.max(0.8, dpi / 72));
        if (controller.signal.aborted) return;
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (value) => (value ? resolve(value) : reject(new ToolError('failed'))),
            'image/jpeg',
            0.85,
          );
        });
        images.push({
          name: `page-${pageNumber}.jpg`,
          file: new File([blob], `page-${pageNumber}.jpg`, { type: 'image/jpeg' }),
        });
        setProgress(0.02 + ((index + 1) / selected.length) * 0.2);
      }

      const ocrResults = await runOcrJob(
        images,
        language,
        ({ page: pageIndex, value }) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          setPage(pageIndex);
          setProgress(0.25 + value * 0.7);
        },
        controller.signal,
      );
      if (!mountedRef.current || controller.signal.aborted) return;
      setResults(ocrResults);
      setOutputName(`${safeBaseName(file.name)}-ocr.txt`);
      setProgress(1);
      setStage('done');
    } catch (error) {
      if (controller.signal.aborted) return;
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
    } finally {
      if (ocrAbortRef.current === controller) ocrAbortRef.current = null;
    }
  }

  if (stage === 'working') {
    return (
      <OcrWorking
        percent={Math.round(progress * 100)}
        page={page}
        total={Math.max(1, pageCount)}
        onCancel={() => {
          ocrAbortRef.current?.abort();
          setProgress(0);
          setPage(0);
          setStage('input');
        }}
      />
    );
  }
  if (stage === 'error') {
    return <OcrError code={errorCode} onReset={reset} />;
  }
  if (stage === 'done' && results) {
    return <OcrDone pages={results} outputName={outputName} onReset={reset} />;
  }

  return (
    <div className="grid gap-6" data-testid="pdf-ocr-input">
      <input
        ref={pickerRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void chooseFile(picked);
        }}
      />
      {!file ? (
        <FileDrop
          accept=".pdf,application/pdf"
          title={t('dropTitle')}
          hint={t('dropHint')}
          buttonLabel={t('chooseFile')}
          activeLabel={t('dropActive')}
          onFile={(file) => void chooseFile(file)}
        />
      ) : (
        <>
          <p className="flex items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            <span className="truncate">{file.name}</span>
            <button
              type="button"
              onClick={reset}
              className="shrink-0 text-sm font-medium text-primary hover:underline"
            >
              start over
            </button>
          </p>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id="ocr-lang" label={t('languageLabel')} hint={t('languageHint')}>
              <select
                id="ocr-lang"
                value={language}
                onChange={(event) => setLanguage(event.target.value as OcrLanguage)}
                className={selectClass}
              >
                <option value="eng">{t('lang.eng')}</option>
                <option value="ben">{t('lang.ben')}</option>
                <option value="eng+ben">{t('lang.both')}</option>
              </select>
            </Field>
            <Field id="ocr-dpi" label={t('dpiLabel')} hint={t('dpiHint')}>
              <input
                id="ocr-dpi"
                type="range"
                min={72}
                max={200}
                step={12}
                value={dpi}
                onChange={(event) => setDpi(Number(event.target.value))}
                className="mt-3 w-full accent-primary"
              />
              <p className="mt-1 text-xs text-muted-foreground">{dpi} DPI</p>
            </Field>
            <RangeField
              label={t('pagesLabel')}
              hint={t('pagesHint', { max: OCR_PAGE_LIMIT })}
              value={pages}
              onChange={setPages}
              pageCount={pageCount}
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
            className={buttonClass('primary')}
            data-testid="ocr-run"
          >
            {t('run')}
          </button>
          <p className="text-xs text-muted-foreground">{t('note')}</p>
        </>
      )}
    </div>
  );
}

export function ImageOcrTool() {
  const t = useTranslations('ImageTools.ocr');
  const ocrT = useTranslations('PdfTools.ocr');

  const [stage, setStage] = useState<Stage>('input');
  const [files, setFiles] = useState<File[]>([]);
  const [language, setLanguage] = useState<OcrLanguage>('eng');
  const [page, setPage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<OcrPageResult[] | null>(null);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const mountedRef = useRef(true);
  const ocrAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      ocrAbortRef.current?.abort();
    };
  }, []);

  function reset() {
    ocrAbortRef.current?.abort();
    ocrAbortRef.current = null;
    setStage('input');
    setFiles([]);
    setResults(null);
    setErrorCode('failed');
    setPage(0);
    setProgress(0);
  }

  async function run() {
    if (files.length === 0) return;
    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setStage('working');
    setPage(0);
    setProgress(0.05);
    try {
      const results = await runOcrJob(
        files.map((file) => ({ name: file.name, file })),
        language,
        ({ page: pageIndex, value }) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          setPage(pageIndex);
          setProgress(0.05 + value * 0.93);
        },
        controller.signal,
      );
      if (!mountedRef.current || controller.signal.aborted) return;
      setResults(results);
      setProgress(1);
      setStage('done');
    } catch (error) {
      if (controller.signal.aborted) return;
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
    } finally {
      if (ocrAbortRef.current === controller) ocrAbortRef.current = null;
    }
  }

  if (stage === 'working') {
    return (
      <OcrWorking
        percent={Math.round(progress * 100)}
        page={page}
        total={Math.max(1, files.length)}
        onCancel={() => {
          ocrAbortRef.current?.abort();
          setProgress(0);
          setPage(0);
          setStage('input');
        }}
      />
    );
  }
  if (stage === 'error') {
    return <OcrError code={errorCode} onReset={reset} />;
  }
  if (stage === 'done' && results) {
    return (
      <OcrDone
        pages={results}
        outputName={`${files[0] ? safeBaseName(files[0].name) : 'images'}-ocr.txt`}
        onReset={reset}
      />
    );
  }

  return (
    <div className="grid gap-6" data-testid="image-ocr-input">
      <input
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        id="image-ocr-picker"
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []).slice(0, OCR_PAGE_LIMIT);
          const oversized = picked.find((file) => file.size > MAX_OCR_IMAGE_BYTES);
          event.target.value = '';
          if (oversized) {
            setErrorCode('tooLarge');
            setStage('error');
            return;
          }
          setFiles(picked);
        }}
      />
      <div className="rounded-card border border-dashed border-border bg-card p-5 text-center">
        <h2 className="text-base font-semibold text-foreground">{t('dropTitle')}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{t('dropHint')}</p>
        <button
          type="button"
          onClick={() => document.getElementById('image-ocr-picker')?.click()}
          className={buttonClass('secondary', 'mt-4')}
        >
          {t('chooseFile')}
        </button>
        {files.length > 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            {t('picked', { count: files.length })}
          </p>
        )}
      </div>
      <Field id="image-ocr-lang" label={ocrT('languageLabel')} hint={ocrT('languageHint')}>
        <select
          id="image-ocr-lang"
          value={language}
          onChange={(event) => setLanguage(event.target.value as OcrLanguage)}
          className={selectClass}
        >
          <option value="eng">{ocrT('lang.eng')}</option>
          <option value="ben">{ocrT('lang.ben')}</option>
          <option value="eng+ben">{ocrT('lang.both')}</option>
        </select>
      </Field>
      <button
        type="button"
        onClick={() => void run()}
        disabled={files.length === 0}
        className={buttonClass('primary')}
        data-testid="ocr-run"
      >
        {t('run')}
      </button>
      <p className="text-xs text-muted-foreground">{t('note')}</p>
    </div>
  );
}
