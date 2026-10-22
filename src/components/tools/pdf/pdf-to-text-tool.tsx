'use client';

import { useTranslations } from 'next-intl';
import { safeBaseName } from '@/lib/download';
import { inspectPdfFile } from '@/lib/pdf-job';
import { extractPdfText } from '@/lib/pdf-render';
import { JobTool } from '@/components/tools/job-tool';
import { parsePageSelection } from '@/tools/pdf/page-ranges';
import { RangeField } from './pdf-fields';
import { PdfPagePreview } from './pdf-page-preview';

type TextOptions = { pages: string };

export function PdfToTextTool() {
  const t = useTranslations('PdfTools.toText');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<TextOptions>
      accept=".pdf,application/pdf"
      maxBytes={100 * 1024 * 1024}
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
        const blob = new Blob([result.text], { type: 'text/plain;charset=utf-8' });
        return [
          {
            name: `${safeBaseName(first.file.name)}-text.txt`,
            blob,
            text: result.text,
          },
        ];
      }}
      renderOptions={({ files, options, updateOptions, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_12rem]">
          <RangeField
            label={t('pagesLabel')}
            hint={t('pagesHint')}
            value={options.pages}
            onChange={(pages) => updateOptions({ pages })}
            pageCount={pageCount}
          />
          {files[0] ? <PdfPagePreview file={files[0].file} /> : null}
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
