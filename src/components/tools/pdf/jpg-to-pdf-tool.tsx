'use client';

import { useTranslations } from 'next-intl';
import { inspectImageFile } from '@/lib/image-job';
import { runPdfJob } from '@/lib/pdf-job';
import { JobTool } from '@/components/tools/job-tool';
import { LocalImage } from '@/components/tools/local-image';
import { Field, inputClass } from './pdf-fields';

type JpgToPdfOptions = { pageSize: 'fit' | 'a4'; margin: number };

export function JpgToPdfTool() {
  const t = useTranslations('PdfTools.jpgToPdf');

  return (
    <JobTool<JpgToPdfOptions>
      accept=".jpg,.jpeg,.png,image/jpeg,image/png"
      multiple
      maxFiles={30}
      maxBytes={50 * 1024 * 1024}
      initialOptions={{ pageSize: 'fit', margin: 0 }}
      inspect={inspectImageFile}
      validate={(_files, options) =>
        options.margin < 0 || options.margin > 120 ? t('invalidMargin') : null
      }
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'jpg-to-pdf', pageSize: options.pageSize, margin: options.margin },
          files.map((entry) => ({ name: entry.file.name, file: entry.file })),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ files, options, updateOptions }) => (
        <div className="grid gap-5">
          <fieldset>
            <legend className="text-sm font-medium text-foreground">{t('pageSizeLabel')}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {(['fit', 'a4'] as const).map((size) => (
                <label
                  key={size}
                  className={`flex cursor-pointer items-start gap-3 rounded-control border p-3 text-sm ${
                    options.pageSize === size
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-background hover:bg-surface'
                  }`}
                >
                  <input
                    type="radio"
                    name="jpg-page-size"
                    checked={options.pageSize === size}
                    onChange={() => updateOptions({ pageSize: size })}
                    className="mt-0.5 accent-primary"
                  />
                  <span>
                    <span className="block font-medium text-foreground">
                      {t(`pageSizes.${size}`)}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      {t(`pageSizeHints.${size}`)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <Field id="jpg-margin" label={t('marginLabel')} hint={t('marginHint')}>
            <input
              id="jpg-margin"
              type="number"
              min={0}
              max={120}
              step={1}
              value={options.margin}
              onChange={(event) => updateOptions({ margin: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>

          <div>
            <p className="text-sm font-medium text-foreground">{t('previewLabel')}</p>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {files.slice(0, 10).map((entry, index) => (
                <div
                  key={`${entry.file.name}-${index}`}
                  className="relative aspect-square overflow-hidden rounded-control border border-border bg-surface"
                >
                  <LocalImage file={entry.file} alt="" className="h-full w-full object-cover" />
                  <span className="absolute right-1 bottom-1 rounded bg-black/65 px-1 text-[10px] font-semibold text-white">
                    {index + 1}
                  </span>
                </div>
              ))}
            </div>
            {files.length > 10 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t('moreImages', { count: files.length - 10 })}
              </p>
            ) : null}
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t('previewHint')}</p>
          </div>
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
