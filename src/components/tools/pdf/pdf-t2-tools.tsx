'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { safeBaseName } from '@/lib/download';
import { inspectPdfFile, runPdfJob } from '@/lib/pdf-job';
import {
  extractPdfText,
  rasterizePdf,
  reflowPdf,
  type SheetSize,
  type FitMode,
  drawPdfPreview,
  drawPageThumbnail,
} from '@/lib/pdf-render';
import { JobTool } from '@/components/tools/job-tool';
import { parsePageSelection } from '@/tools/pdf/page-ranges';
import { diffLines, formatDiffReport } from '@/tools/pdf/text-diff';
import { ToolError } from '@/tools/tool-error';
import { Field, RangeField, selectClass, inputClass, ColorField } from './pdf-fields';
import { PdfPreviewPanel } from './pdf-preview-panel';

const PDF_ACCEPT = '.pdf,application/pdf';
const PDF_MAX_BYTES = 100 * 1024 * 1024;

function jobFiles(files: { file: File }[]): { name: string; file: File }[] {
  return files.map((entry) => ({ name: entry.file.name, file: entry.file }));
}

/** Raster-based rebuilders (flatten / grayscale). */
function RasterTool({ mode }: { mode: 'flatten' | 'grayscale' }) {
  const t = useTranslations(`PdfTools.${mode}`);
  const common = useTranslations('PdfTools');

  return (
    <JobTool<{ dpi: number; quality: number }>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ dpi: 150, quality: 0.75 }}
      inspect={inspectPdfFile}
      validate={(_files, options) => {
        if (options.quality < 0.3 || options.quality > 0.95) {
          return common('validation.invalidSettings');
        }
        return null;
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const pageCount = first.info.pageCount ?? 0;
        const pages = Array.from({ length: pageCount }, (_value, index) => index + 1);
        const result = await rasterizePdf(
          first.file,
          { pages, dpi: options.dpi, quality: options.quality, grayscale: mode === 'grayscale' },
          context.onProgress,
          context.signal,
        );
        return [
          {
            name: `${safeBaseName(first.file.name)}-${mode}.pdf`,
            blob: result.blob,
          },
        ];
      }}
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={`${mode}-dpi`} label={t('dpiLabel')} hint={t('dpiHint')}>
              <input
                id={`${mode}-dpi`}
                type="range"
                min={72}
                max={300}
                step={6}
                value={options.dpi}
                onChange={(event) => updateOptions({ dpi: Number(event.target.value) })}
                className="mt-3 w-full accent-primary"
              />
              <p className="mt-1 text-xs text-muted-foreground">{options.dpi} DPI</p>
            </Field>
            <Field id={`${mode}-quality`} label={t('qualityLabel')}>
              <input
                id={`${mode}-quality`}
                type="range"
                min={0.3}
                max={0.95}
                step={0.05}
                value={options.quality}
                onChange={(event) => updateOptions({ quality: Number(event.target.value) })}
                className="mt-3 w-full accent-primary"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {Math.round(options.quality * 100)}%
              </p>
            </Field>
          </div>
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      doneNote={t('doneNote')}
    />
  );
}

export const FlattenPdfTool = () => <RasterTool mode="flatten" />;
export const GrayscalePdfTool = () => <RasterTool mode="grayscale" />;

type PageSizeOptions = {
  sheetSize: SheetSize;
  orientation: 'portrait' | 'landscape';
  margin: number;
  dpi: number;
  quality: number;
  fit: 'fit' | 'fill' | 'stretch';
  customWidth: number;
  customHeight: number;
  customUnit: 'mm' | 'in';
  backgroundColor: string;
};

export function PageSizePdfTool() {
  const t = useTranslations('PdfTools.pageSize');
  const common = useTranslations('PdfTools');
  const [pageCount, setPageCount] = useState(0);
  const [selectedPage, setSelectedPage] = useState(1);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const previewAbortRef = useRef<AbortController | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<File | null>(null);
  const thumbnailRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const [renderVersion, setRenderVersion] = useState(0);

  useEffect(() => {
    return () => {
      previewAbortRef.current?.abort();
    };
  }, []);

  // Re-render thumbnails and preview whenever the canvases mount or options change
  useEffect(() => {
    const file = fileRef.current;
    if (!file || pageCount === 0) return;

    // Render thumbnails
    for (let i = 1; i <= pageCount; i++) {
      const canvas = thumbnailRefs.current.get(i);
      if (!canvas) continue;
      const controller = new AbortController();
      void drawPageThumbnail(file, i, canvas, 140, 190, controller.signal).catch(() => {
        // Thumbnail failed, not critical
      });
    }

    // Render main preview for the selected page
    const controller = new AbortController();
    previewAbortRef.current?.abort();
    previewAbortRef.current = controller;
    setIsPreviewing(true);
    const canvas = canvasRef.current;
    if (canvas) {
      void drawPageThumbnail(file, selectedPage, canvas, 480, 680, controller.signal)
        .catch(() => {
          // Preview failed, but that's not critical
        })
        .finally(() => {
          if (previewAbortRef.current === controller) {
            setIsPreviewing(false);
            previewAbortRef.current = null;
          }
        });
    } else {
      setIsPreviewing(false);
      previewAbortRef.current = null;
    }
  }, [renderVersion, pageCount, selectedPage]);

  return (
    <JobTool<PageSizeOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{
        sheetSize: 'a4',
        orientation: 'portrait',
        margin: 24,
        dpi: 150,
        quality: 0.75,
        fit: 'fit',
        customWidth: 210,
        customHeight: 297,
        customUnit: 'mm',
        backgroundColor: '#ffffff',
      }}
      inspect={inspectPdfFile}
      validate={(_files, options) =>
        options.margin >= 0 && options.margin <= 120 ? null : common('validation.invalidSettings')
      }
      onFile={(file, info) => {
        fileRef.current = file;
        const count = info?.pageCount ?? 0;
        setPageCount(count);
        setSelectedPage(1);
        // Trigger rendering after DOM mounts
        setRenderVersion((v) => v + 1);
      }}
      onOptionsChange={(files, options, updateOptions) => {
        const file = files[0]?.file;
        if (file && fileRef.current === file) {
          setRenderVersion((v) => v + 1);
        }
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const pageCount = first.info.pageCount ?? 0;
        const pages = Array.from({ length: pageCount }, (_value, index) => index + 1);
        const result = await reflowPdf(
          first.file,
          {
            pages,
            sheetSize: options.sheetSize,
            customWidth: options.customWidth,
            customHeight: options.customHeight,
            customUnit: options.customUnit,
            orientation: options.orientation,
            fit: options.fit,
            margin: options.margin,
            dpi: options.dpi,
            quality: options.quality,
            backgroundColor: options.backgroundColor,
          },
          context.onProgress,
          context.signal,
        );
        return [
          { name: `${safeBaseName(first.file.name)}-${options.sheetSize}.pdf`, blob: result.blob },
        ];
      }}
      renderOptions={({ options, updateOptions, files }) => (
        <div className="grid gap-5 lg:grid-cols-[16rem_1fr_18rem]">
          <aside className="flex flex-col">
            <h3 className="text-sm font-semibold text-foreground">{t('pagesLabel')}</h3>
            <div className="mt-2 max-h-[calc(100vh-8rem)] overflow-y-auto pr-1">
              <div className="flex flex-col gap-3">
                {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSelectedPage(n)}
                    className={`flex flex-col items-center rounded-card border p-1 transition-colors ${
                      selectedPage === n
                        ? 'border-primary bg-surface-strong'
                        : 'border-border bg-white hover:border-primary/50'
                    }`}
                  >
                    <canvas
                      ref={(el) => {
                        if (el) thumbnailRefs.current.set(n, el);
                        else thumbnailRefs.current.delete(n);
                      }}
                      className="h-28 w-full rounded-card bg-white"
                    />
                    <span className="mt-1 text-xs text-muted-foreground">{n}</span>
                  </button>
                ))}
              </div>
            </div>
          </aside>
          <div className="flex flex-col items-center justify-center">
            <canvas
              ref={canvasRef}
              className="max-h-[calc(100vh-8rem)] w-full max-w-4xl rounded-card border border-border bg-white"
              style={{
                aspectRatio: options.orientation === 'landscape' ? '1.414 / 1' : '1 / 1.414',
              }}
            />
            {isPreviewing && (
              <p className="mt-2 text-xs text-muted-foreground">{t('previewing')}</p>
            )}
          </div>
          <aside className="flex flex-col">
            <h3 className="text-sm font-semibold text-foreground">{t('optionsTitle')}</h3>
            <div className="mt-2 grid gap-5">
              <Field id="page-size-sheet" label={t('sheetLabel')} hint={t('sheetHint')}>
                <select
                  id="page-size-sheet"
                  value={options.sheetSize}
                  onChange={(event) =>
                    updateOptions({ sheetSize: event.target.value as SheetSize })
                  }
                  className={selectClass}
                >
                  <option value="a3">{t('sheet.a3')}</option>
                  <option value="a4">{t('sheet.a4')}</option>
                  <option value="a5">{t('sheet.a5')}</option>
                  <option value="letter">{t('sheet.letter')}</option>
                  <option value="legal">{t('sheet.legal')}</option>
                  <option value="custom">{t('sheet.custom')}</option>
                </select>
              </Field>
              {options.sheetSize === 'custom' ? (
                <>
                  <Field id="page-size-custom-unit" label={t('customUnitLabel')}>
                    <select
                      id="page-size-custom-unit"
                      value={options.customUnit}
                      onChange={(event) =>
                        updateOptions({ customUnit: event.target.value as 'mm' | 'in' })
                      }
                      className={selectClass}
                    >
                      <option value="mm">mm</option>
                      <option value="in">in</option>
                    </select>
                  </Field>
                  <Field id="page-size-custom-width" label={t('customWidthLabel')}>
                    <input
                      id="page-size-custom-width"
                      type="number"
                      min={1}
                      value={options.customWidth}
                      onChange={(event) =>
                        updateOptions({ customWidth: Number(event.target.value) })
                      }
                      className={`${inputClass} mt-2`}
                    />
                  </Field>
                  <Field id="page-size-custom-height" label={t('customHeightLabel')}>
                    <input
                      id="page-size-custom-height"
                      type="number"
                      min={1}
                      value={options.customHeight}
                      onChange={(event) =>
                        updateOptions({ customHeight: Number(event.target.value) })
                      }
                      className={`${inputClass} mt-2`}
                    />
                  </Field>
                </>
              ) : null}
              <Field id="page-size-orientation" label={t('orientationLabel')}>
                <select
                  id="page-size-orientation"
                  value={options.orientation}
                  onChange={(event) =>
                    updateOptions({ orientation: event.target.value as 'portrait' | 'landscape' })
                  }
                  className={selectClass}
                >
                  <option value="portrait">{t('orientation.portrait')}</option>
                  <option value="landscape">{t('orientation.landscape')}</option>
                </select>
              </Field>
              <Field id="page-size-fit" label={t('fitLabel')}>
                <select
                  id="page-size-fit"
                  value={options.fit}
                  onChange={(event) =>
                    updateOptions({ fit: event.target.value as 'fit' | 'fill' | 'stretch' })
                  }
                  className={selectClass}
                >
                  <option value="fit">{t('fit.fit')}</option>
                  <option value="fill">{t('fit.fill')}</option>
                  <option value="stretch">{t('fit.stretch')}</option>
                </select>
              </Field>
              <ColorField
                id="page-size-bg"
                label={t('backgroundColorLabel')}
                value={options.backgroundColor}
                onChange={(value) => updateOptions({ backgroundColor: value })}
              />
              <Field id="page-size-margin" label={t('marginLabel')} hint={t('marginHint')}>
                <input
                  id="page-size-margin"
                  type="number"
                  min={0}
                  max={120}
                  value={options.margin}
                  onChange={(event) => updateOptions({ margin: Number(event.target.value) })}
                  className={`${inputClass} mt-2`}
                />
              </Field>
            </div>
          </aside>
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      doneNote={t('doneNote')}
    />
  );
}

type CropOptions = {
  top: number;
  right: number;
  bottom: number;
  left: number;
  pages: string;
};

export function CropPdfTool() {
  const t = useTranslations('PdfTools.crop');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<CropOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ top: 36, right: 36, bottom: 36, left: 36, pages: '1' }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return { ...current, pages: pageCount > 0 ? '1-' + pageCount : current.pages };
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        try {
          parsePageSelection(options.pages, pageCount);
        } catch {
          return common('validation.invalidRange', { count: pageCount });
        }
        if ([options.top, options.right, options.bottom, options.left].some((value) => value < 0)) {
          return t('invalidMargin');
        }
        return null;
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        return runPdfJob(
          {
            kind: 'crop',
            top: options.top,
            right: options.right,
            bottom: options.bottom,
            left: options.left,
            pages: options.pages,
          },
          jobFiles(files),
          context.onProgress,
          context.signal,
        );
      }}
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-4 sm:grid-cols-3">
            {(
              [
                ['top', t('margins.top')],
                ['bottom', t('margins.bottom')],
                ['left', t('margins.left')],
                ['right', t('margins.right')],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} id={`crop-${key}`} label={`${label} (pt)`}>
                <input
                  id={`crop-${key}`}
                  type="number"
                  min={0}
                  max={400}
                  value={options[key]}
                  onChange={(event) =>
                    updateOptions({ [key]: Number(event.target.value) } as Partial<CropOptions>)
                  }
                  className={`${inputClass} mt-2`}
                />
              </Field>
            ))}
            <RangeField
              label={t('pagesLabel')}
              hint={t('pagesHint')}
              value={options.pages}
              onChange={(pages) => updateOptions({ pages })}
              pageCount={pageCount}
            />
          </div>
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      doneNote={t('doneNote')}
    />
  );
}

export function NUpPdfTool() {
  const t = useTranslations('PdfTools.nUp');

  return (
    <JobTool<{ per: 2 | 4 | 6; margin: number; gap: number }>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ per: 2, margin: 16, gap: 12 }}
      inspect={inspectPdfFile}
      validate={(_files, options) => ([2, 4, 6].includes(options.per) ? null : t('invalidLayout'))}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        return runPdfJob(
          { kind: 'n-up', per: options.per, margin: options.margin, gap: options.gap },
          jobFiles(files),
          context.onProgress,
          context.signal,
        );
      }}
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="nup-per" label={t('perLabel')} hint={t('perHint', { count: pageCount })}>
              <select
                id="nup-per"
                value={options.per}
                onChange={(event) =>
                  updateOptions({ per: Number(event.target.value) as 2 | 4 | 6 })
                }
                className={selectClass}
              >
                <option value="2">{t('per.two')}</option>
                <option value="4">{t('per.four')}</option>
                <option value="6">{t('per.six')}</option>
              </select>
            </Field>
            <Field id="nup-margin" label={t('marginLabel')}>
              <input
                id="nup-margin"
                type="number"
                min={0}
                max={120}
                value={options.margin}
                onChange={(event) => updateOptions({ margin: Number(event.target.value) })}
                className={`${inputClass} mt-2`}
              />
            </Field>
            <Field id="nup-gap" label={t('gapLabel')}>
              <input
                id="nup-gap"
                type="number"
                min={0}
                max={120}
                value={options.gap}
                onChange={(event) => updateOptions({ gap: Number(event.target.value) })}
                className={`${inputClass} mt-2`}
              />
            </Field>
          </div>
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      doneNote={t('doneNote')}
    />
  );
}

export function RepairPdfTool() {
  const t = useTranslations('PdfTools.repair');

  return (
    <JobTool<Record<string, never>>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{}}
      inspect={inspectPdfFile}
      validate={() => null}
      execute={async (files, _options, context) => {
        const first = files[0];
        if (!first) return [];
        return runPdfJob({ kind: 'repair' }, jobFiles(files), context.onProgress, context.signal);
      }}
      renderOptions={({ files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <p className="text-sm text-muted-foreground">{t('note')}</p>
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      doneNote={t('doneNote')}
    />
  );
}

export function PdfToMarkdownTool() {
  const t = useTranslations('PdfTools.toMarkdown');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<{ pages: string }>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ pages: '1' }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return { ...current, pages: pageCount > 0 ? '1-' + pageCount : current.pages };
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        try {
          parsePageSelection(options.pages, pageCount);
          return null;
        } catch {
          return common('validation.invalidRange', { count: pageCount });
        }
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const pageCount = first.info.pageCount ?? 0;
        const pages = parsePageSelection(options.pages, pageCount);
        const result = await extractPdfText(first.file, pages, context.onProgress, context.signal);
        const markdown = result.text
          .split(/\n{2,}/)
          .map((part) => part.trim())
          .filter(Boolean);
        const sections = pages
          .map((pageNumber) => `## Page ${pageNumber}\n\n${markdown[pageNumber - 1] ?? ''}`)
          .join('\n\n');
        const blob = new Blob([sections], { type: 'text/markdown;charset=utf-8' });
        return [
          {
            name: `${safeBaseName(first.file.name)}.md`,
            blob,
            text: sections,
          },
        ];
      }}
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <RangeField
            label={t('pagesLabel')}
            hint={t('pagesHint')}
            value={options.pages}
            onChange={(pages) => updateOptions({ pages })}
            pageCount={pageCount}
          />
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      doneNote={t('doneNote')}
    />
  );
}

export function ComparePdfTool() {
  const t = useTranslations('PdfTools.compare');

  return (
    <JobTool<{ whole: boolean }>
      accept={PDF_ACCEPT}
      multiple
      maxFiles={2}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ whole: true }}
      inspect={inspectPdfFile}
      validate={(files) => {
        if (files.length < 2) return t('needTwo');
        if (files.length > 2) return t('onlyTwo');
        return null;
      }}
      execute={async (files, _options, context) => {
        const a = files[0];
        const b = files[1];
        if (!a || !b) return [];
        const pagesA = Array.from({ length: a.info.pageCount ?? 0 }, (_value, index) => index + 1);
        const pagesB = Array.from({ length: b.info.pageCount ?? 0 }, (_value, index) => index + 1);
        const textA = (await extractPdfText(a.file, pagesA, context.onProgress, context.signal))
          .text;
        const textB = (await extractPdfText(b.file, pagesB, context.onProgress, context.signal))
          .text;
        if (!textA.trim() && !textB.trim()) throw new ToolError('unsupported');
        const diff = diffLines(textA.split('\n'), textB.split('\n'));
        const report = formatDiffReport(a.file.name, b.file.name, diff);
        const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
        return [
          {
            name: 'comparison.txt',
            blob,
            text: report,
          },
        ];
      }}
      renderOptions={() => <p className="text-sm text-muted-foreground">{t('note')}</p>}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      doneNote={t('doneNote')}
    />
  );
}
