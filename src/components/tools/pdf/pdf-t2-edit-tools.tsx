'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PageViewport } from 'pdfjs-dist';
import { buttonClass } from '@/components/button-link';
import { downloadBlob, safeBaseName } from '@/lib/download';
import {
  readEditorPageInfo,
  readEditorTextItems,
  renderEditorPage,
  type EditorPageInfo,
  type EditorTextItemInfo,
} from '@/lib/pdf-editor-render';
import { openPdfBytes, type OpenPdf } from '@/lib/pdf-render';
import { inspectPdfForm, runPdfJob } from '@/lib/pdf-job';
import { exportPdfInWorker } from '@/tools/pdf/editor-client';
import type { EditorDocumentState, EditorImageItem, EditorShapeItem } from '@/tools/pdf/editor';
import type { FormFieldInfo } from '@/tools/pdf/tier2';
import { Field, Toggle, inputClass, selectClass } from './pdf-fields';
import { normalizeRect, PdfPageCanvas, pdfPointFromPointer, pdfRectStyle } from './pdf-page-canvas';
import { FileDrop } from '../file-drop';
import { ToolError, toToolError, type ToolErrorCode } from '@/tools/tool-error';

const PDF_ACCEPT = '.pdf,application/pdf';
const PDF_MAX_BYTES = 100 * 1024 * 1024;
const MAX_REDACT_PAGES = 100;
const MAX_REDACT_HITS = 300;
const WORK_BENCH = 'FileTools.workbench';

type Stage = 'input' | 'working' | 'done' | 'error';

type RedactBox = {
  id: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

type RedactDrag =
  | {
      kind: 'draw';
      start: { x: number; y: number };
      current: { x: number; y: number };
    }
  | {
      kind: 'move';
      id: string;
      start: { x: number; y: number };
      origin: { x: number; y: number };
    }
  | {
      kind: 'resize';
      id: string;
      start: { x: number; y: number };
      origin: { width: number; height: number };
    };

function newRedactBoxId(): string {
  return `redact-box-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// Sign PDF: draw a signature on a pad and stamp it onto one page
// ---------------------------------------------------------------------------

function bytesToBlob(bytes: Uint8Array, type = 'application/pdf'): Blob {
  const copy = bytes.slice();
  return new Blob([copy.buffer as ArrayBuffer], { type });
}

function clearCanvas(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
}

function canvasHasInk(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext('2d');
  if (!context) return false;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let index = 3; index < data.length; index += 4) {
    if ((data[index] ?? 0) > 10) return true;
  }
  return false;
}

async function canvasPngBytes(
  canvas: HTMLCanvasElement,
): Promise<{ bytes: ArrayBuffer; aspect: number }> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error('canvas'))), 'image/png');
  });
  return {
    bytes: await blob.arrayBuffer(),
    aspect: canvas.height / canvas.width,
  };
}

export function SignPdfTool() {
  const t = useTranslations('PdfTools.sign');
  const commonT = useTranslations(WORK_BENCH);
  const errorsT = useTranslations('FileTools.errors');

  const [stage, setStage] = useState<Stage | 'placing'>('input');
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageInfo, setPageInfo] = useState<EditorPageInfo | null>(null);
  const [signature, setSignature] = useState<{ dataUrl: string; aspect: number } | null>(null);
  const [options, setOptions] = useState({ page: '1', xCenter: 50, yTop: 85, heightPct: 10 });
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);
  const [optionError, setOptionError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const mountedRef = useRef(true);
  const openRef = useRef<OpenPdf | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void openRef.current?.destroy();
      openRef.current = null;
    };
  }, []);

  function reset() {
    openRef.current?.destroy();
    openRef.current = null;
    setStage('input');
    setFile(null);
    setSignature(null);
    setResult(null);
    setPageInfo(null);
    setProgress(0);
    setOptionError(null);
  }

  async function chooseFile(next: File) {
    if (next.size > PDF_MAX_BYTES) {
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
      const info = await readEditorPageInfo(opened.pdf, 1);
      if (!mountedRef.current) return;
      setPageInfo(info);
      setOptions((current) => ({ ...current, page: '1' }));
      setErrorCode('failed');
    } catch {
      if (!mountedRef.current) return;
      setErrorCode('invalidPdf');
      setStage('error');
    } finally {
      /* open finished */
    }
  }

  useEffect(() => {
    if (!file || stage === 'working' || stage === 'done' || stage === 'error') return;
    const opened = openRef.current;
    const target = previewRef.current;
    if (!opened || !target) return;
    const page = Number(options.page);
    if (!Number.isInteger(page) || page < 1 || page > pageCount) return;

    let cancelled = false;
    const scratch = document.createElement('canvas');
    void renderEditorPage(opened.pdf, page, scratch, 1.4)
      .then(() => {
        if (cancelled || !previewRef.current) return;
        const canvas = previewRef.current;
        canvas.width = scratch.width;
        canvas.height = scratch.height;
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) return;
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(scratch, 0, 0);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [file, stage, options.page, pageCount]);

  function placeOnPage(event: React.MouseEvent<HTMLDivElement>) {
    if (!signature) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    setOptions((current) => ({
      ...current,
      xCenter: Math.round(Math.min(95, Math.max(5, x))),
      yTop: Math.round(Math.min(Math.max(0, 100 - current.heightPct), Math.max(0, y))),
    }));
  }

  function pointerDraw(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas || !drawingRef.current) return;
    const rect = canvas.getBoundingClientRect();
    const context = canvas.getContext('2d');
    if (!context) return;
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    context.lineWidth = Math.max(3, canvas.width * 0.012);
    context.lineCap = 'round';
    context.strokeStyle = '#0f172a';
    context.lineTo(x, y);
    context.stroke();
  }

  async function saveSignature() {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    if (!canvasHasInk(canvas)) {
      setOptionError(t('emptySignature'));
      return false;
    }
    const { aspect } = await canvasPngBytes(canvas);
    setSignature({ dataUrl: canvas.toDataURL('image/png'), aspect: aspect || 0.35 });
    clearCanvas(canvas);
    setOptionError(null);
    return true;
  }

  async function run() {
    if (!file || !signature) return;
    const page = Math.round(options.page === '' ? 0 : Number(options.page));
    if (!Number.isFinite(page) || page < 1 || page > Math.max(1, pageCount)) {
      setOptionError(t('invalidPage', { max: Math.max(1, pageCount) }));
      return;
    }
    const opened = openRef.current;
    if (!opened) return;

    const info = await readEditorPageInfo(opened.pdf, page).catch(() => null);
    if (!info) {
      setErrorCode('invalidPdf');
      setStage('error');
      return;
    }
    setPageInfo(info);
    const height = Math.max(16, (Math.min(80, Math.max(3, options.heightPct)) / 100) * info.height);
    const width = height / (signature.aspect || 0.35);
    const cx = (Math.min(100, Math.max(0, options.xCenter)) / 100) * info.width;
    const yTopPct = Math.min(100, Math.max(0, options.yTop)) / 100;
    const x = Math.max(2, Math.min(info.width - width - 2, cx - width / 2));
    const heightUp = height;
    const yBottom = Math.max(2, info.height - yTopPct * info.height - heightUp);

    const bytesBase64 = signature.dataUrl.slice('data:image/png;base64,'.length);
    const pngBytes = Uint8Array.from(atob(bytesBase64), (char) => char.charCodeAt(0));
    const item: EditorImageItem = {
      id: `sign-${Date.now()}`,
      page,
      type: 'image',
      x,
      y: yBottom,
      width,
      height: heightUp,
      color: '#000000',
      opacity: 1,
      bytes: pngBytes.buffer.slice(0) as ArrayBuffer,
      mime: 'image/png',
      name: 'signature.png',
    };

    setStage('working');
    setProgress(0.1);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const state: EditorDocumentState = { items: [item], removals: [] };
      const exported = await exportPdfInWorker(bytes, state, (value) => {
        if (mountedRef.current) setProgress(0.1 + value * 0.85);
      });
      const name = `${safeBaseName(file.name)}-signed.pdf`;
      setResult({
        name,
        blob: new Blob(
          [
            exported.bytes.buffer.slice(
              (exported.bytes as Uint8Array<ArrayBuffer>).byteOffset,
              (exported.bytes as Uint8Array<ArrayBuffer>).byteOffset + exported.bytes.byteLength,
            ) as ArrayBuffer,
          ],
          { type: 'application/pdf' },
        ),
      });
      setProgress(1);
      setStage('done');
    } catch (error) {
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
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
        <button type="button" onClick={reset} className={buttonClass('secondary', 'mt-5')}>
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

  // stage 'placing'
  if (file) {
    return (
      <div className="grid gap-6" data-testid="sign-placing">
        <div className="flex h-14 items-center justify-between rounded-card border border-border bg-card px-5">
          <p className="truncate text-sm text-muted-foreground">{file.name}</p>
          <button
            type="button"
            onClick={reset}
            className="ml-3 shrink-0 text-sm font-medium text-primary hover:underline"
          >
            {commonT('startOver')}
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <canvas
              ref={canvasRef}
              width={480}
              height={180}
              className="w-full touch-none rounded-card border border-border bg-white"
              onPointerDown={(event) => {
                if (!canvasRef.current) return;
                drawingRef.current = true;
                event.currentTarget.setPointerCapture?.(event.pointerId);
                pointerDraw(event);
              }}
              onPointerMove={pointerDraw}
              onPointerUp={() => {
                drawingRef.current = false;
              }}
              data-testid="sign-pad"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (canvasRef.current) clearCanvas(canvasRef.current);
                }}
                className={buttonClass('secondary')}
              >
                {t('clearPad')}
              </button>
              <button
                type="button"
                onClick={() => void saveSignature()}
                className={buttonClass('primary')}
                data-testid="sign-save"
              >
                {t('saveSignature')}
              </button>
            </div>
            {signature && (
              <div className="mt-4 flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={signature.dataUrl}
                  alt={t('signatureAlt')}
                  className="h-12 rounded-control border border-border bg-white"
                />
                <button
                  type="button"
                  onClick={() => setSignature(null)}
                  className="text-sm font-medium text-danger hover:underline"
                >
                  {t('discardSignature')}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-card border border-border bg-surface p-3 sm:p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">{t('previewLabel')}</p>
              <p className="text-xs text-muted-foreground">
                {signature ? t('clickToPlace') : t('saveFirst')}
              </p>
            </div>
            <div
              className="relative mx-auto w-fit max-w-full cursor-crosshair"
              onClick={placeOnPage}
            >
              <canvas
                ref={previewRef}
                aria-hidden="true"
                className="block h-auto max-h-[45vh] w-auto max-w-full rounded-[2px] border border-border bg-white shadow-sm"
              />
              {signature ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={signature.dataUrl}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute -translate-x-1/2"
                  style={{
                    top: `${options.yTop}%`,
                    left: `${options.xCenter}%`,
                    height: `${options.heightPct}%`,
                    maxWidth: '94%',
                  }}
                />
              ) : null}
            </div>
          </div>

          <div className="grid gap-5">
            <Field
              id="sign-page"
              label={t('pageLabel')}
              hint={t('pageHint', { max: Math.max(1, pageCount) })}
            >
              <input
                id="sign-page"
                type="number"
                min={1}
                max={Math.max(1, pageCount)}
                value={options.page}
                onChange={(event) =>
                  setOptions((current) => ({ ...current, page: event.target.value }))
                }
                className={inputClass}
              />
            </Field>
            <Field id="sign-x" label={t('xLabel')} hint={t('axisHint')}>
              <input
                id="sign-x"
                type="range"
                min={5}
                max={95}
                value={options.xCenter}
                onChange={(event) =>
                  setOptions((current) => ({ ...current, xCenter: Number(event.target.value) }))
                }
                className="mt-3 w-full accent-primary"
              />
            </Field>
            <Field id="sign-y" label={t('yLabel')} hint={t('axisHint')}>
              <input
                id="sign-y"
                type="range"
                min={0}
                max={95}
                value={options.yTop}
                onChange={(event) =>
                  setOptions((current) => ({ ...current, yTop: Number(event.target.value) }))
                }
                className="mt-3 w-full accent-primary"
              />
            </Field>
            <Field id="sign-height" label={t('heightLabel')} hint={t('axisHint')}>
              <input
                id="sign-height"
                type="range"
                min={3}
                max={60}
                value={options.heightPct}
                onChange={(event) =>
                  setOptions((current) => ({ ...current, heightPct: Number(event.target.value) }))
                }
                className="mt-3 w-full accent-primary"
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              {pageInfo
                ? t('placementNote', { width: pageInfo.width, height: pageInfo.height })
                : ''}
            </p>
          </div>
        </div>

        {optionError && (
          <p role="alert" className="text-sm text-danger">
            {optionError}
          </p>
        )}

        <button
          type="button"
          onClick={() => void run()}
          disabled={!signature}
          className={buttonClass('primary')}
          data-testid="sign-run"
        >
          {t('run')}
        </button>
        <p className="text-xs text-muted-foreground">{t('note')}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4" data-testid="sign-input">
      <input
        ref={pickerRef}
        type="file"
        accept={PDF_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void chooseFile(picked);
        }}
      />
      <FileDrop
        accept={PDF_ACCEPT}
        title={t('dropTitle')}
        hint={t('dropHint')}
        buttonLabel={t('chooseFile')}
        activeLabel={t('dropActive')}
        onFile={(file) => void chooseFile(file)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Redact PDF: remove matching text and black-out the spots
// ---------------------------------------------------------------------------

type RedactHit = {
  page: number;
  index: number;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  selected: boolean;
};

export function RedactPdfTool() {
  const t = useTranslations('PdfTools.redact');
  const previewT = useTranslations('PdfTools.preview');
  const commonT = useTranslations(WORK_BENCH);
  const errorsT = useTranslations('FileTools.errors');

  const [stage, setStage] = useState<Stage>('input');
  const [file, setFile] = useState<File | null>(null);
  const [terms, setTerms] = useState('');
  const [hits, setHits] = useState<RedactHit[]>([]);
  const [boxes, setBoxes] = useState<RedactBox[]>([]);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [boxMode, setBoxMode] = useState<'select' | 'draw'>('select');
  const [selectedBox, setSelectedBox] = useState<string | null>(null);
  const [drag, setDrag] = useState<RedactDrag | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{
    name: string;
    blob: Blob;
    removed: number;
    boxes: number;
  } | null>(null);
  const [optionError, setOptionError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [previewPdf, setPreviewPdf] = useState<OpenPdf['pdf'] | null>(null);
  const mountedRef = useRef(true);
  const openRef = useRef<OpenPdf | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void openRef.current?.destroy();
      openRef.current = null;
    };
  }, []);

  function reset() {
    openRef.current?.destroy();
    openRef.current = null;
    setPreviewPdf(null);
    setStage('input');
    setFile(null);
    setHits([]);
    setBoxes([]);
    setPage(1);
    setPageCount(1);
    setBoxMode('select');
    setSelectedBox(null);
    setDrag(null);
    setResult(null);
    setErrorCode('failed');
    setProgress(0);
    setOptionError(null);
    setTerms('');
  }

  async function chooseFile(next: File) {
    if (next.size > PDF_MAX_BYTES) {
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
      setPreviewPdf(opened.pdf);
      setFile(next);
      setHits([]);
      setBoxes([]);
      setPage(1);
      setPageCount(opened.pdf.numPages);
      setBoxMode('select');
      setSelectedBox(null);
      setErrorCode('failed');
    } catch {
      if (!mountedRef.current) return;
      setErrorCode('invalidPdf');
      setStage('error');
    }
  }

  const parsedTerms = terms
    .split(/[,\n]/)
    .map((term) => term.trim().toLowerCase())
    .filter((term) => term.length >= 2);

  function hitMatches(item: EditorTextItemInfo): boolean {
    if (item.text.trim().length === 0) return false;
    const lower = item.text.toLowerCase();
    return parsedTerms.some((term) => lower.includes(term));
  }

  async function analyse() {
    const opened = openRef.current;
    if (!file || !opened) return;
    if (parsedTerms.length === 0) {
      setOptionError(t('termRequired'));
      return;
    }
    setScanning(true);
    setAnalysisProgress(0.05);
    setOptionError(null);
    try {
      const pageCount = Math.min(MAX_REDACT_PAGES, opened.pdf.numPages);
      const found: RedactHit[] = [];
      for (let page = 1; page <= pageCount; page += 1) {
        if (!mountedRef.current) return;
        const items = await readEditorTextItems(opened.pdf, page);
        for (const item of items) {
          if (found.length >= MAX_REDACT_HITS) break;
          if (!hitMatches(item)) continue;
          found.push({
            page,
            index: item.index,
            text: item.text,
            x: item.x,
            y: item.y,
            width: item.width,
            fontSize: item.fontSize,
            selected: true,
          });
        }
        setAnalysisProgress(0.05 + (page / pageCount) * 0.9);
        if (found.length >= MAX_REDACT_HITS) break;
      }
      setHits(found);
      if (found.length > 0) {
        setPage(found[0]?.page ?? 1);
      } else {
        setOptionError(t('noMatches'));
      }
    } catch {
      setErrorCode('invalidPdf');
      setStage('error');
    } finally {
      setScanning(false);
    }
  }

  function toggleHit(page: number, index: number) {
    setHits((current) =>
      current.map((hit) =>
        hit.page === page && hit.index === index ? { ...hit, selected: !hit.selected } : hit,
      ),
    );
  }

  function removeSelectedBox() {
    if (!selectedBox) return;
    setBoxes((current) => current.filter((box) => box.id !== selectedBox));
    setSelectedBox(null);
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>, viewport: PageViewport) {
    if (event.button !== 0) return;
    if (boxMode === 'draw') {
      const target = event.target as HTMLElement;
      if (target.closest('[data-redact-box]') || target.closest('[data-redact-hit]')) return;
      overlayRef.current?.setPointerCapture(event.pointerId);
      const point = pdfPointFromPointer(viewport, event.currentTarget, event);
      setDrag({ kind: 'draw', start: point, current: point });
      setSelectedBox(null);
      return;
    }
    if (event.target === event.currentTarget) setSelectedBox(null);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>, viewport: PageViewport) {
    if (!drag) return;
    const point = pdfPointFromPointer(viewport, event.currentTarget, event);
    if (drag.kind === 'draw') {
      setDrag({ ...drag, current: point });
      return;
    }
    if (drag.kind === 'move') {
      setBoxes((current) =>
        current.map((box) =>
          box.id === drag.id
            ? {
                ...box,
                x: drag.origin.x + (point.x - drag.start.x),
                y: drag.origin.y + (point.y - drag.start.y),
              }
            : box,
        ),
      );
      return;
    }
    setBoxes((current) =>
      current.map((box) =>
        box.id === drag.id
          ? {
              ...box,
              width: Math.max(4, drag.origin.width + (point.x - drag.start.x)),
              height: Math.max(4, drag.origin.height + (point.y - drag.start.y)),
            }
          : box,
      ),
    );
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag) return;
    if (drag.kind === 'draw') {
      const rect = normalizeRect(drag.start, drag.current);
      if (rect.width >= 4 && rect.height >= 4) {
        const box: RedactBox = { id: newRedactBoxId(), page, ...rect };
        setBoxes((current) => [...current, box]);
        setSelectedBox(box.id);
        setOptionError(null);
      }
    }
    setDrag(null);
    if (overlayRef.current?.hasPointerCapture(event.pointerId)) {
      overlayRef.current.releasePointerCapture(event.pointerId);
    }
  }

  function handlePointerCancel(event: React.PointerEvent<HTMLDivElement>) {
    setDrag(null);
    if (overlayRef.current?.hasPointerCapture(event.pointerId)) {
      overlayRef.current.releasePointerCapture(event.pointerId);
    }
  }

  function startMove(
    event: React.PointerEvent<HTMLDivElement>,
    box: RedactBox,
    viewport: PageViewport,
  ) {
    if (boxMode !== 'select' || event.button !== 0) return;
    event.stopPropagation();
    overlayRef.current?.setPointerCapture(event.pointerId);
    setSelectedBox(box.id);
    const point = pdfPointFromPointer(viewport, overlayRef.current ?? event.currentTarget, event);
    setDrag({
      kind: 'move',
      id: box.id,
      start: point,
      origin: { x: box.x, y: box.y },
    });
  }

  function startResize(
    event: React.PointerEvent<HTMLButtonElement>,
    box: RedactBox,
    viewport: PageViewport,
  ) {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    overlayRef.current?.setPointerCapture(event.pointerId);
    setSelectedBox(box.id);
    const point = pdfPointFromPointer(viewport, overlayRef.current ?? event.currentTarget, event);
    setDrag({
      kind: 'resize',
      id: box.id,
      start: point,
      origin: { width: box.width, height: box.height },
    });
  }

  async function run() {
    if (!file) return;
    const selected = hits.filter((hit) => hit.selected);
    if (selected.length === 0 && boxes.length === 0) {
      setOptionError(t('selectRequired'));
      return;
    }
    setStage('working');
    setProgress(0.1);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const hitHighlights: EditorShapeItem[] = selected.map((hit) => ({
        id: `redact-${hit.page}-${hit.index}`,
        page: hit.page,
        x: hit.x - 1,
        y: hit.y - 1.5,
        width: hit.width + 2,
        height: hit.fontSize + 3,
        color: '#000000',
        opacity: 1,
        type: 'highlight',
        borderWidth: 0,
      }));
      const boxHighlights: EditorShapeItem[] = boxes.map((box) => ({
        id: box.id,
        page: box.page,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        color: '#000000',
        opacity: 1,
        type: 'highlight',
        borderWidth: 0,
      }));
      const removals = selected.map((hit) => ({ page: hit.page, index: hit.index }));
      const exported = await exportPdfInWorker(
        bytes,
        {
          items: [...hitHighlights, ...boxHighlights],
          removals,
        },
        (value) => {
          if (mountedRef.current) setProgress(0.1 + value * 0.85);
        },
      );
      setResult({
        name: `${safeBaseName(file.name)}-redacted.pdf`,
        blob: bytesToBlob(exported.bytes),
        removed: selected.length,
        boxes: boxes.length,
      });
      setProgress(1);
      setStage('done');
    } catch (error) {
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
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
        <p className="mt-1 text-sm text-muted-foreground">{t('workingHint')}</p>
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
        <button type="button" onClick={reset} className={buttonClass('secondary', 'mt-5')}>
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
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {result.removed > 0 ? t('doneNote', { count: result.removed }) : t('doneNoteZero')}
        </p>
        {result.boxes > 0 ? (
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t('doneNoteBoxes', { count: result.boxes })}
          </p>
        ) : null}
        <p className="mt-2 text-sm text-danger">{t('verifyWarning')}</p>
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
    <div className="grid gap-6" data-testid="redact-input">
      <input
        ref={pickerRef}
        type="file"
        accept={PDF_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void chooseFile(picked);
        }}
      />
      {!file ? (
        <FileDrop
          accept={PDF_ACCEPT}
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
              {commonT('startOver')}
            </button>
          </p>

          {previewPdf ? (
            <div className="grid gap-3 rounded-card border border-border bg-surface p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{t('previewTitle')}</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPage((current) => Math.max(1, current - 1));
                      setSelectedBox(null);
                    }}
                    disabled={page <= 1}
                    aria-label={previewT('previousPage')}
                    className="inline-flex size-11 items-center justify-center rounded-control border border-border bg-card text-lg text-foreground hover:bg-surface-strong disabled:opacity-40"
                  >
                    ‹
                  </button>
                  <span className="min-w-24 text-center text-xs font-medium text-muted-foreground">
                    {previewT('pageOf', { page, total: pageCount })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPage((current) => Math.min(pageCount, current + 1));
                      setSelectedBox(null);
                    }}
                    disabled={page >= pageCount}
                    aria-label={previewT('nextPage')}
                    className="inline-flex size-11 items-center justify-center rounded-control border border-border bg-card text-lg text-foreground hover:bg-surface-strong disabled:opacity-40"
                  >
                    ›
                  </button>
                </div>
              </div>

              <PdfPageCanvas
                pdf={previewPdf}
                pageNumber={page}
                loadingLabel={previewT('loading')}
                errorLabel={previewT('unavailable')}
                canvasClassName="block h-auto max-h-[52vh] w-auto max-w-full rounded-[2px] border border-border bg-white shadow-sm"
              >
                {(viewport) => (
                  <div
                    ref={overlayRef}
                    className={`absolute inset-0 ${
                      boxMode === 'draw' ? 'cursor-crosshair touch-none' : ''
                    }`}
                    onPointerDown={(event) => handlePointerDown(event, viewport)}
                    onPointerMove={(event) => handlePointerMove(event, viewport)}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerCancel}
                  >
                    {hits
                      .filter((hit) => hit.page === page)
                      .map((hit) => (
                        <button
                          key={`${hit.page}-${hit.index}`}
                          type="button"
                          data-redact-hit
                          aria-pressed={hit.selected}
                          aria-label={t('hitToggle', { text: hit.text })}
                          title={hit.text}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleHit(hit.page, hit.index);
                          }}
                          className={`absolute rounded-[2px] border-2 ${
                            boxMode === 'draw' ? 'pointer-events-none' : ''
                          } ${
                            hit.selected
                              ? 'border-danger bg-danger/25'
                              : 'border-danger/40 bg-danger/5'
                          }`}
                          style={pdfRectStyle(viewport, {
                            x: hit.x - 1,
                            y: hit.y - 1.5,
                            width: hit.width + 2,
                            height: hit.fontSize + 3,
                          })}
                        />
                      ))}

                    {boxes
                      .filter((box) => box.page === page)
                      .map((box) => (
                        <div
                          key={box.id}
                          data-redact-box
                          tabIndex={boxMode === 'select' ? 0 : -1}
                          title={t('boxesTitle', { count: boxes.length })}
                          onPointerDown={(event) => startMove(event, box, viewport)}
                          onClick={(event) => event.stopPropagation()}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setSelectedBox(box.id);
                            } else if (event.key === 'Delete' || event.key === 'Backspace') {
                              event.preventDefault();
                              setBoxes((current) => current.filter((item) => item.id !== box.id));
                              setSelectedBox(null);
                            }
                          }}
                          className={`absolute rounded-[2px] border-2 bg-danger/30 outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            boxMode === 'draw' ? 'pointer-events-none' : 'cursor-move'
                          } ${selectedBox === box.id ? 'border-primary ring-2 ring-primary' : 'border-danger'}`}
                          style={pdfRectStyle(viewport, box)}
                        >
                          {selectedBox === box.id && boxMode === 'select' ? (
                            <button
                              type="button"
                              aria-label={t('resizeBox')}
                              title={t('resizeBox')}
                              onPointerDown={(event) => startResize(event, box, viewport)}
                              onClick={(event) => event.stopPropagation()}
                              className="absolute -right-5 -bottom-5 flex size-11 touch-none items-center justify-center rounded-full"
                            >
                              <span className="size-4 rounded-full border-2 border-white bg-primary shadow" />
                            </button>
                          ) : null}
                        </div>
                      ))}

                    {drag?.kind === 'draw' ? (
                      <div
                        className="pointer-events-none absolute rounded-[2px] border-2 border-dashed border-primary bg-primary/15"
                        style={pdfRectStyle(viewport, normalizeRect(drag.start, drag.current))}
                      />
                    ) : null}
                  </div>
                )}
              </PdfPageCanvas>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={boxMode === 'draw'}
                  onClick={() => setBoxMode('draw')}
                  className={`inline-flex min-h-11 items-center rounded-control border px-3 text-sm font-semibold ${
                    boxMode === 'draw'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-foreground hover:bg-surface-strong'
                  }`}
                >
                  {t('drawBox')}
                </button>
                <button
                  type="button"
                  aria-pressed={boxMode === 'select'}
                  onClick={() => setBoxMode('select')}
                  className={`inline-flex min-h-11 items-center rounded-control border px-3 text-sm font-semibold ${
                    boxMode === 'select'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-foreground hover:bg-surface-strong'
                  }`}
                >
                  {t('selectMode')}
                </button>
                {boxes.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setBoxes([]);
                      setSelectedBox(null);
                    }}
                    className="inline-flex min-h-11 items-center rounded-control px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
                  >
                    {t('clearBoxes')}
                  </button>
                ) : null}
                {selectedBox ? (
                  <button
                    type="button"
                    onClick={removeSelectedBox}
                    className="inline-flex min-h-11 items-center rounded-control px-2 text-sm font-medium text-danger hover:underline"
                  >
                    {t('removeBox')}
                  </button>
                ) : null}
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">{t('drawHint')}</p>
              {boxes.length > 0 ? (
                <p className="text-xs font-medium text-foreground">
                  {t('boxesTitle', { count: boxes.length })}
                </p>
              ) : null}
            </div>
          ) : null}

          <Field id="redact-terms" label={t('termsLabel')} hint={t('termsHint')}>
            <textarea
              id="redact-terms"
              value={terms}
              onChange={(event) => setTerms(event.target.value)}
              rows={2}
              placeholder={t('termsPlaceholder')}
              className={`${inputClass} mt-2`}
            />
          </Field>

          <button
            type="button"
            onClick={() => void analyse()}
            disabled={scanning}
            className={buttonClass('secondary', 'self-start')}
            data-testid="redact-scan"
          >
            {scanning ? t('scanning') : t('scan')}
          </button>
          {scanning && (
            <div className="mx-auto h-1.5 w-full max-w-md overflow-hidden rounded-full bg-surface-strong">
              <div
                className="h-full bg-primary transition-[width]"
                style={{ width: `${Math.round(analysisProgress * 100)}%` }}
              />
            </div>
          )}

          {hits.length > 0 && (
            <div className="rounded-card border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">
                  {t('hitsTitle', { count: hits.length })}
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setHits((current) => current.map((hit) => ({ ...hit, selected: true })))
                    }
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    {t('selectAll')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHits((current) => current.map((hit) => ({ ...hit, selected: false })))
                    }
                    className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
                  >
                    {t('selectNone')}
                  </button>
                </div>
              </div>
              <ul className="mt-3 max-h-72 overflow-auto pr-1">
                {hits.map((hit) => (
                  <li
                    key={`${hit.page}-${hit.index}`}
                    className="flex items-center gap-2 rounded-control px-3 py-2 text-sm hover:bg-surface"
                  >
                    <input
                      type="checkbox"
                      checked={hit.selected}
                      aria-label={t('hitToggle', { text: hit.text })}
                      onChange={() => toggleHit(hit.page, hit.index)}
                      className="size-4 shrink-0 accent-primary"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPage(hit.page);
                        setSelectedBox(null);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left"
                      title={t('viewPage', { page: hit.page })}
                    >
                      <span className="text-xs text-muted-foreground">p{hit.page}</span>
                      <span className="truncate">{hit.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {optionError && (
            <p role="alert" className="text-sm text-danger">
              {optionError}
            </p>
          )}

          <button
            type="button"
            onClick={() => void run()}
            disabled={hits.filter((hit) => hit.selected).length === 0 && boxes.length === 0}
            className={buttonClass('primary')}
            data-testid="redact-run"
          >
            {t('run')}
          </button>
          <p className="text-xs text-muted-foreground">{t('note')}</p>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fill forms: read AcroForm fields and fill them locally
// ---------------------------------------------------------------------------

export function FillFormsTool() {
  const t = useTranslations('PdfTools.fillForms');
  const previewT = useTranslations('PdfTools.preview');
  const commonT = useTranslations(WORK_BENCH);
  const errorsT = useTranslations('FileTools.errors');

  const [stage, setStage] = useState<Stage | 'fields'>('input');
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState<FormFieldInfo[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [flatten, setFlatten] = useState(false);
  const [noFields, setNoFields] = useState(false);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [selectedField, setSelectedField] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ name: string; blob: Blob; filled: number } | null>(null);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const [previewPdf, setPreviewPdf] = useState<OpenPdf['pdf'] | null>(null);
  const mountedRef = useRef(true);
  const openRef = useRef<OpenPdf | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void openRef.current?.destroy();
      openRef.current = null;
    };
  }, []);

  function reset() {
    void openRef.current?.destroy();
    openRef.current = null;
    setPreviewPdf(null);
    setStage('input');
    setFile(null);
    setFields([]);
    setValues({});
    setResult(null);
    setErrorCode('failed');
    setProgress(0);
    setNoFields(false);
    setPage(1);
    setPageCount(1);
    setSelectedField(null);
  }

  async function chooseFile(next: File) {
    if (next.size > PDF_MAX_BYTES) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }
    let opened: OpenPdf | null = null;
    try {
      opened = await openPdfBytes(new Uint8Array(await next.arrayBuffer()));
      const found = await inspectPdfForm(next);
      if (!mountedRef.current) {
        await opened.destroy();
        return;
      }
      openRef.current?.destroy();
      openRef.current = opened;
      setPreviewPdf(opened.pdf);
      setFile(next);
      setNoFields(found.length === 0);
      setPage(1);
      setPageCount(opened.pdf.numPages);
      setSelectedField(null);
      const initial: Record<string, string> = {};
      for (const field of found) {
        if (field.type === 'text' || field.type === 'dropdown' || field.type === 'radio') {
          initial[field.name] = field.value;
        } else if (field.type === 'checkbox') {
          initial[field.name] = field.value === 'true' ? 'true' : 'false';
        }
      }
      setFields(found);
      setValues(initial);
      setStage('fields');
    } catch {
      await opened?.destroy();
      if (!mountedRef.current) return;
      setErrorCode('invalidPdf');
      setStage('error');
    }
  }

  function updateValue(name: string, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  function focusField(field: FormFieldInfo) {
    const position = fields.findIndex((item) => item.name === field.name);
    if (position < 0) return;
    setSelectedField(field.name);
    const element = document.getElementById(`form-field-${position}`);
    element?.focus();
    element?.scrollIntoView({ block: 'center' });
  }

  function markField(field: FormFieldInfo) {
    setSelectedField(field.name);
    const first = field.rects[0];
    if (first) setPage(first.page);
  }

  async function run() {
    if (!file) return;
    setStage('working');
    setProgress(0.15);
    try {
      const outputs = await runPdfJob(
        { kind: 'forms-fill', values, flatten },
        [{ name: file.name, file }],
        setProgress,
        new AbortController().signal,
      );
      const output = outputs[0];
      if (!output) throw new ToolError('emptyOutput');
      setResult({ name: output.name, blob: output.blob, filled: fields.length });
      setProgress(1);
      setStage('done');
    } catch (error) {
      setErrorCode(toToolError(error, 'failed').code);
      setStage('error');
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
        <button type="button" onClick={reset} className={buttonClass('secondary', 'mt-5')}>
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
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {t('doneNote', { count: result.filled })}
        </p>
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
    <div className="grid gap-6" data-testid="fill-forms-input">
      <input
        type="file"
        accept={PDF_ACCEPT}
        className="hidden"
        id="fill-forms-picker"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void chooseFile(picked);
        }}
      />
      {!file ? (
        <>
          <FileDrop
            accept={PDF_ACCEPT}
            title={t('dropTitle')}
            hint={t('dropHint')}
            buttonLabel={t('chooseFile')}
            activeLabel={t('dropActive')}
            onFile={(file) => void chooseFile(file)}
          />
        </>
      ) : (
        <>
          <p className="flex items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            <span className="truncate">{file.name}</span>
            <button
              type="button"
              onClick={reset}
              className="shrink-0 text-sm font-medium text-primary hover:underline"
            >
              {commonT('startOver')}
            </button>
          </p>

          {noFields ? (
            <p
              role="status"
              className="rounded-card border border-border bg-card p-4 text-sm text-muted-foreground"
            >
              {t('noFields')}
            </p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="grid gap-3 self-start rounded-card border border-border bg-surface p-3 sm:p-4 lg:sticky lg:top-24">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{t('previewTitle')}</p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPage((current) => Math.max(1, current - 1));
                        setSelectedField(null);
                      }}
                      disabled={page <= 1}
                      aria-label={previewT('previousPage')}
                      className="inline-flex size-11 items-center justify-center rounded-control border border-border bg-card text-lg text-foreground hover:bg-surface-strong disabled:opacity-40"
                    >
                      ‹
                    </button>
                    <span className="min-w-24 text-center text-xs font-medium text-muted-foreground">
                      {previewT('pageOf', { page, total: pageCount })}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPage((current) => Math.min(pageCount, current + 1));
                        setSelectedField(null);
                      }}
                      disabled={page >= pageCount}
                      aria-label={previewT('nextPage')}
                      className="inline-flex size-11 items-center justify-center rounded-control border border-border bg-card text-lg text-foreground hover:bg-surface-strong disabled:opacity-40"
                    >
                      ›
                    </button>
                  </div>
                </div>

                {previewPdf ? (
                  <PdfPageCanvas
                    pdf={previewPdf}
                    pageNumber={page}
                    loadingLabel={previewT('loading')}
                    errorLabel={previewT('unavailable')}
                    canvasClassName="block h-auto max-h-[58vh] w-auto max-w-full rounded-[2px] border border-border bg-white shadow-sm"
                  >
                    {(viewport) => (
                      <div className="absolute inset-0">
                        {fields.flatMap((field, position) => {
                          if (field.type === 'unknown') return [];
                          const label = field.name || `${t('unnamedField')} ${position + 1}`;
                          return field.rects
                            .filter((rect) => rect.page === page)
                            .map((rect, rectIndex) => {
                              const active = selectedField === field.name;
                              return (
                                <button
                                  key={`${field.name}-${rect.page}-${rectIndex}`}
                                  type="button"
                                  data-form-field={field.name}
                                  aria-label={t('fieldAction')}
                                  title={t('fieldOnPage', { name: label })}
                                  onClick={() => focusField(field)}
                                  className={`absolute rounded-[2px] border-2 ${
                                    active
                                      ? 'border-primary bg-primary/25'
                                      : 'border-primary/60 bg-primary/10 hover:bg-primary/20'
                                  }`}
                                  style={pdfRectStyle(viewport, rect)}
                                >
                                  {active ? (
                                    <span className="pointer-events-none absolute -top-7 left-0 max-w-48 truncate rounded bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground">
                                      {label}
                                    </span>
                                  ) : null}
                                </button>
                              );
                            });
                        })}
                      </div>
                    )}
                  </PdfPageCanvas>
                ) : null}

                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t('fieldsPreviewHint')}
                </p>
                {!fields.some((field) => field.rects.some((rect) => rect.page === page)) ? (
                  <p className="text-xs text-muted-foreground">{t('noFieldsOnPage')}</p>
                ) : null}
              </div>

              <div className="grid content-start gap-4">
                <p className="text-sm text-muted-foreground">
                  {t('fieldsHint', { count: fields.length })}
                </p>
                <div className="grid gap-4 rounded-card border border-border bg-card p-4">
                  {fields.map((field, position) => {
                    const id = `form-field-${position}`;
                    const label = field.name || `${t('unnamedField')} ${position + 1}`;
                    const value = values[field.name] ?? '';
                    if (field.type === 'checkbox') {
                      return (
                        <Toggle
                          key={id}
                          label={label}
                          checked={value === 'true'}
                          onFocus={() => markField(field)}
                          onChange={(checked) =>
                            updateValue(field.name, checked ? 'true' : 'false')
                          }
                        />
                      );
                    }
                    if (
                      (field.type === 'dropdown' || field.type === 'radio') &&
                      field.options.length > 0
                    ) {
                      return (
                        <Field key={id} id={id} label={label} hint={t(`${field.type}Field`)}>
                          <select
                            id={id}
                            value={value}
                            onFocus={() => markField(field)}
                            onChange={(event) => updateValue(field.name, event.target.value)}
                            className={selectClass}
                          >
                            <option value="">{t('placeholderOption')}</option>
                            {field.options.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        </Field>
                      );
                    }
                    if (field.type === 'radio') {
                      return (
                        <Field key={id} id={id} label={label} hint={t('radioField')}>
                          <input
                            id={id}
                            type="text"
                            value={value}
                            onFocus={() => markField(field)}
                            onChange={(event) => updateValue(field.name, event.target.value)}
                            className={inputClass}
                          />
                        </Field>
                      );
                    }
                    if (field.type === 'unknown') {
                      return (
                        <p key={id} className="text-xs text-muted-foreground">
                          {t('skippedField', { name: label })}
                        </p>
                      );
                    }
                    return (
                      <Field key={id} id={id} label={label}>
                        <input
                          id={id}
                          type="text"
                          value={value}
                          onFocus={() => markField(field)}
                          onChange={(event) => updateValue(field.name, event.target.value)}
                          className={inputClass}
                        />
                      </Field>
                    );
                  })}
                </div>
                <Toggle
                  checked={flatten}
                  onChange={setFlatten}
                  label={t('flattenLabel')}
                  hint={t('flattenHint')}
                />
                <button
                  type="button"
                  onClick={() => void run()}
                  className={buttonClass('primary')}
                  data-testid="fill-forms-run"
                >
                  {t('run')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
