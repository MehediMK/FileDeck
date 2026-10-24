'use client';

import { useTranslations } from 'next-intl';
import { safeBaseName } from '@/lib/download';
import { inspectPdfFile, runPdfJob } from '@/lib/pdf-job';
import { rasterizePdf } from '@/lib/pdf-render';
import { JobTool, type JobFile } from '@/components/tools/job-tool';
import { parsePageSelection } from '@/tools/pdf/page-ranges';
import { Field, RangeField, selectClass } from './pdf-fields';
import { PdfPreviewPanel } from './pdf-preview-panel';

const PDF_ACCEPT = '.pdf,application/pdf';
const PDF_MAX_BYTES = 100 * 1024 * 1024;

type CompressOptions = {
  mode: 'safe' | 'strong';
  quality: number;
  dpi: number;
  pages: string;
};

function toJobFiles(files: JobFile[]): { name: string; file: File }[] {
  return files.map((entry) => ({ name: entry.file.name, file: entry.file }));
}

export function CompressPdfTool() {
  const t = useTranslations('PdfTools.compress');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<CompressOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ mode: 'safe', quality: 0.7, dpi: 150, pages: '1' }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return { ...current, pages: pageCount > 0 ? '1-' + pageCount : '1' };
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        try {
          const pages = parsePageSelection(options.pages, pageCount);
          if (options.mode === 'strong' && pages.length > 100) {
            return common('validation.tooManyOutputs');
          }
          return null;
        } catch {
          return common('validation.invalidRange', { count: pageCount });
        }
      }}
      execute={async (files, options, context) => {
        if (options.mode === 'safe') {
          return runPdfJob(
            { kind: 'compress-safe' },
            toJobFiles(files),
            context.onProgress,
            context.signal,
          );
        }
        const first = files[0];
        if (!first) return [];
        const pageCount = first.info.pageCount ?? 0;
        const pages = parsePageSelection(options.pages, pageCount);
        const result = await rasterizePdf(
          first.file,
          { pages, dpi: options.dpi, quality: options.quality },
          context.onProgress,
          context.signal,
        );
        return [{ name: `${safeBaseName(first.file.name)}-compressed.pdf`, blob: result.blob }];
      }}
      renderOptions={({ files, options, updateOptions, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-5">
            <fieldset>
              <legend className="text-sm font-medium text-foreground">{t('modeLabel')}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {(['safe', 'strong'] as const).map((mode) => (
                  <label
                    key={mode}
                    className={`flex cursor-pointer items-start gap-3 rounded-control border p-3 text-sm ${
                      options.mode === mode
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-background hover:bg-surface'
                    }`}
                  >
                    <input
                      type="radio"
                      name="compress-mode"
                      checked={options.mode === mode}
                      onChange={() => updateOptions({ mode })}
                      className="mt-0.5 accent-primary"
                    />
                    <span>
                      <span className="block font-medium text-foreground">{t(`mode.${mode}`)}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                        {t(`modeHint.${mode}`)}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {options.mode === 'strong' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="compress-quality" label={t('qualityLabel')}>
                  <input
                    id="compress-quality"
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
                <Field id="compress-dpi" label={t('dpiLabel')}>
                  <select
                    id="compress-dpi"
                    value={options.dpi}
                    onChange={(event) => updateOptions({ dpi: Number(event.target.value) })}
                    className={selectClass}
                  >
                    <option value={96}>96 DPI</option>
                    <option value={150}>150 DPI</option>
                    <option value={300}>300 DPI</option>
                  </select>
                </Field>
              </div>
            ) : null}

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
      doneNote={(current) => (current.mode === 'strong' ? t('doneNoteStrong') : t('doneNoteSafe'))}
    />
  );
}
