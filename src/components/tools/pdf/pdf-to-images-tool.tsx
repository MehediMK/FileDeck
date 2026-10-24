'use client';

import { useTranslations } from 'next-intl';
import { inspectPdfFile } from '@/lib/pdf-job';
import { renderPdfPages } from '@/lib/pdf-render';
import { JobTool } from '@/components/tools/job-tool';
import { parsePageSelection } from '@/tools/pdf/page-ranges';
import { Field, RangeField, selectClass } from './pdf-fields';
import { PdfPreviewPanel } from './pdf-preview-panel';

const PDF_ACCEPT = '.pdf,application/pdf';

type ToImagesOptions = { dpi: number; pages: string; quality: number };

type PdfToImagesToolProps = { format: 'jpeg' | 'png' };

function PdfToImagesTool({ format }: PdfToImagesToolProps) {
  const t = useTranslations('PdfTools.toImages');
  const common = useTranslations('PdfTools');
  const formatLabel = t(`format.${format}`);

  return (
    <JobTool<ToImagesOptions>
      accept={PDF_ACCEPT}
      maxBytes={100 * 1024 * 1024}
      initialOptions={{ dpi: 150, pages: '1', quality: 0.85 }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return { ...current, pages: pageCount > 0 ? '1-' + pageCount : current.pages };
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        try {
          const pages = parsePageSelection(options.pages, pageCount);
          return pages.length > 100 ? common('validation.tooManyOutputs') : null;
        } catch {
          return common('validation.invalidRange', { count: pageCount });
        }
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const pageCount = first.info.pageCount ?? 0;
        const pages = parsePageSelection(options.pages, pageCount);
        const rendered = await renderPdfPages(
          first.file,
          { pages, format, dpi: options.dpi, quality: options.quality },
          context.onProgress,
          context.signal,
        );
        return rendered.map((page) => ({ name: page.name, blob: page.blob }));
      }}
      renderOptions={({ files, options, updateOptions, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="images-dpi" label={t('dpiLabel')} hint={t('dpiHint')}>
              <select
                id="images-dpi"
                value={options.dpi}
                onChange={(event) => updateOptions({ dpi: Number(event.target.value) })}
                className={selectClass}
              >
                <option value={72}>72 DPI</option>
                <option value={150}>150 DPI</option>
                <option value={300}>300 DPI</option>
              </select>
            </Field>
            {format === 'jpeg' ? (
              <Field id="images-quality" label={t('qualityLabel')}>
                <input
                  id="images-quality"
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
            ) : (
              <div className="rounded-control border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                {t('pngHint')}
              </div>
            )}
            <div className="sm:col-span-2">
              <RangeField
                label={t('pagesLabel')}
                hint={t('pagesHint')}
                value={options.pages}
                onChange={(pages) => updateOptions({ pages })}
                pageCount={pageCount}
              />
            </div>
          </div>
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle', { format: formatLabel })}
      dropHint={t('dropHint', { format: formatLabel })}
      optionsTitle={t('optionsTitle')}
      runLabel={t(`run.${format}`)}
      previewOutputs
    />
  );
}

export function PdfToJpgTool() {
  return <PdfToImagesTool format="jpeg" />;
}

export function PdfToPngTool() {
  return <PdfToImagesTool format="png" />;
}
