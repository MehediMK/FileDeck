'use client';

import { useTranslations } from 'next-intl';
import { inspectPdfFile, runPdfJob } from '@/lib/pdf-job';
import { JobTool, type JobFile } from '@/components/tools/job-tool';
import {
  allPages,
  parsePageOrder,
  parsePageSelection,
  parseRangeGroups,
} from '@/tools/pdf/page-ranges';
import type { PdfMetadata, TextPosition } from '@/tools/pdf/operations';
import {
  Field,
  PageOrderEditor,
  RangeField,
  SchematicPage,
  Toggle,
  inputClass,
  selectClass,
} from './pdf-fields';
import { PdfPreviewPanel } from './pdf-preview-panel';

const PDF_ACCEPT = '.pdf,application/pdf';
const PDF_MAX_BYTES = 100 * 1024 * 1024;

type BaseJobFile = { name: string; file: File };

function toJobFiles(files: JobFile[]): BaseJobFile[] {
  return files.map((entry) => ({ name: entry.file.name, file: entry.file }));
}

function totalPages(files: JobFile[]): number {
  return files.reduce((sum, entry) => sum + (entry.info.pageCount ?? 0), 0);
}

const EMPTY_METADATA: PdfMetadata = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  creator: '',
  producer: '',
};

export function MergePdfTool() {
  const t = useTranslations('PdfTools.merge');
  const common = useTranslations('PdfTools');

  return (
    <JobTool
      accept={PDF_ACCEPT}
      multiple
      maxFiles={20}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{}}
      inspect={inspectPdfFile}
      execute={(files, _options, context) =>
        runPdfJob({ kind: 'merge' }, toJobFiles(files), context.onProgress, context.signal)
      }
      renderOptions={({ files }) => (
        <div className="rounded-control border border-border bg-surface p-4">
          <p className="text-sm text-foreground">{t('orderHint')}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {common('summary.files', { count: files.length })} ·{' '}
            {common('summary.pages', { count: totalPages(files) })}
          </p>
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}

type SplitOptions = { mode: 'ranges' | 'each'; ranges: string };

export function SplitPdfTool() {
  const t = useTranslations('PdfTools.split');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<SplitOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ mode: 'ranges', ranges: '1-1' }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        if (pageCount < 1) return current;
        const middle = Math.ceil(pageCount / 2);
        return {
          ...current,
          ranges: pageCount === 1 ? '1' : `1-${middle},${middle + 1}-${pageCount}`,
        };
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        if (options.mode === 'each') {
          return pageCount > 100 ? common('validation.tooManyOutputs') : null;
        }
        try {
          const groups = parseRangeGroups(options.ranges, pageCount);
          return groups.length > 100 ? common('validation.tooManyOutputs') : null;
        } catch {
          return common('validation.invalidRange', { count: pageCount });
        }
      }}
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'split', mode: options.mode, ranges: options.ranges },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-5">
            <fieldset>
              <legend className="text-sm font-medium text-foreground">{t('modeLabel')}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {(['ranges', 'each'] as const).map((mode) => (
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
                      name="split-mode"
                      value={mode}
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

            {options.mode === 'ranges' ? (
              <RangeField
                kind="groups"
                label={t('rangesLabel')}
                hint={t('rangesHint')}
                value={options.ranges}
                onChange={(ranges) => updateOptions({ ranges })}
                pageCount={pageCount}
              />
            ) : (
              <p className="rounded-control border border-border bg-surface p-3 text-sm text-muted-foreground">
                {t('eachHint', { count: pageCount })}
              </p>
            )}
          </div>
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}

type PagesOptions = { pages: string };

export function RemovePagesPdfTool() {
  const t = useTranslations('PdfTools.removePages');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<PagesOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ pages: '1' }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return pageCount > 0 ? { ...current, pages: '1' } : current;
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        try {
          const selected = parsePageSelection(options.pages, pageCount);
          return selected.length >= pageCount ? t('removeAllError') : null;
        } catch {
          return common('validation.invalidRange', { count: pageCount });
        }
      }}
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'remove-pages', pages: options.pages },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, files, pageCount }) => {
        let selected = 0;
        try {
          selected = parsePageSelection(options.pages, pageCount).length;
        } catch {
          selected = 0;
        }
        return (
          <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
            <div className="grid gap-4">
              <RangeField
                label={t('pagesLabel')}
                hint={t('pagesHint')}
                value={options.pages}
                onChange={(pages) => updateOptions({ pages })}
                pageCount={pageCount}
              />
              {selected > 0 && selected < pageCount ? (
                <p className="rounded-control border border-border bg-surface p-3 text-sm text-muted-foreground">
                  {t('preview', { kept: pageCount - selected, removed: selected })}
                </p>
              ) : null}
            </div>
            {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
          </div>
        );
      }}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}

export function ExtractPagesPdfTool() {
  const t = useTranslations('PdfTools.extractPages');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<PagesOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ pages: '1' }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return pageCount > 0
          ? { ...current, pages: pageCount === 1 ? '1' : `1-${Math.min(3, pageCount)}` }
          : current;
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
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'extract-pages', pages: options.pages },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, files, pageCount }) => {
        let selected = 0;
        try {
          selected = parsePageSelection(options.pages, pageCount).length;
        } catch {
          selected = 0;
        }
        return (
          <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
            <div className="grid gap-4">
              <RangeField
                label={t('pagesLabel')}
                hint={t('pagesHint')}
                value={options.pages}
                onChange={(pages) => updateOptions({ pages })}
                pageCount={pageCount}
              />
              {selected > 0 ? (
                <p className="rounded-control border border-border bg-surface p-3 text-sm text-muted-foreground">
                  {t('preview', { count: selected })}
                </p>
              ) : null}
            </div>
            {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
          </div>
        );
      }}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}

type OrganiseOptions = { order: number[] };

export function OrganisePdfTool() {
  const t = useTranslations('PdfTools.organise');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<OrganiseOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ order: [] }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return { ...current, order: allPages(pageCount) };
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        try {
          parsePageOrder(options.order.join(','), pageCount);
          return options.order.length === 0 ? common('validation.emptyOrder') : null;
        } catch {
          return common('validation.invalidOrder');
        }
      }}
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'organise', order: options.order },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <PageOrderEditor
            order={options.order}
            pageCount={pageCount}
            onChange={(order) => updateOptions({ order })}
          />
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}

type RotateOptions = { angle: 90 | 180 | 270; pages: string };

export function RotatePdfTool() {
  const t = useTranslations('PdfTools.rotate');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<RotateOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ angle: 90, pages: '1' }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return { ...current, pages: pageCount > 0 ? '1-' + pageCount : '1' };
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
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'rotate', angle: options.angle, pages: options.pages },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="rotate-angle" label={t('angleLabel')}>
              <select
                id="rotate-angle"
                value={options.angle}
                onChange={(event) =>
                  updateOptions({ angle: Number(event.target.value) as 90 | 180 | 270 })
                }
                className={selectClass}
              >
                <option value={90}>{t('angles.90')}</option>
                <option value={180}>{t('angles.180')}</option>
                <option value={270}>{t('angles.270')}</option>
              </select>
            </Field>
            <div className="sm:col-span-2">
              <RangeField
                label={t('pagesLabel')}
                hint={t('pagesHint')}
                value={options.pages}
                onChange={(pages) => updateOptions({ pages })}
                pageCount={pageCount}
              />
            </div>
            <p className="rounded-control border border-border bg-surface p-3 text-sm text-muted-foreground sm:col-span-2">
              {t('hint')}
            </p>
          </div>
          {files[0] ? <PdfPreviewPanel file={files[0].file} pageCount={pageCount} /> : null}
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}

type PageNumberOptions = {
  pages: string;
  position: TextPosition;
  start: number;
  format: 'number' | 'number-of-total';
  fontSize: number;
  margin: number;
};

export function PageNumbersPdfTool() {
  const t = useTranslations('PdfTools.pageNumbers');
  const common = useTranslations('PdfTools');
  const positions: TextPosition[] = [
    'bottom-left',
    'bottom-center',
    'bottom-right',
    'top-left',
    'top-center',
    'top-right',
  ];

  return (
    <JobTool<PageNumberOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{
        pages: '1',
        position: 'bottom-center',
        start: 1,
        format: 'number',
        fontSize: 11,
        margin: 36,
      }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return { ...current, pages: pageCount > 0 ? '1-' + pageCount : '1' };
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        try {
          parsePageSelection(options.pages, pageCount);
        } catch {
          return common('validation.invalidRange', { count: pageCount });
        }
        if (options.start < 0 || options.fontSize < 6 || options.fontSize > 36) {
          return common('validation.invalidSettings');
        }
        if (options.margin < 0 || options.margin > 120) {
          return common('validation.invalidSettings');
        }
        return null;
      }}
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'page-numbers', ...options },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, pageCount }) => {
        const sample =
          options.format === 'number-of-total'
            ? `${options.start} / ${pageCount}`
            : `${options.start}`;
        return (
          <div className="grid gap-5 lg:grid-cols-[1fr_12rem]">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="pn-position" label={t('positionLabel')}>
                <select
                  id="pn-position"
                  value={options.position}
                  onChange={(event) =>
                    updateOptions({ position: event.target.value as TextPosition })
                  }
                  className={selectClass}
                >
                  {positions.map((position) => (
                    <option key={position} value={position}>
                      {t(`positions.${position}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="pn-format" label={t('formatLabel')}>
                <select
                  id="pn-format"
                  value={options.format}
                  onChange={(event) =>
                    updateOptions({
                      format: event.target.value as 'number' | 'number-of-total',
                    })
                  }
                  className={selectClass}
                >
                  <option value="number">{t('formats.number')}</option>
                  <option value="number-of-total">{t('formats.numberOfTotal')}</option>
                </select>
              </Field>
              <Field id="pn-start" label={t('startLabel')}>
                <input
                  id="pn-start"
                  type="number"
                  min={0}
                  max={9999}
                  value={options.start}
                  onChange={(event) => updateOptions({ start: Number(event.target.value) })}
                  className={inputClass}
                />
              </Field>
              <Field id="pn-size" label={t('sizeLabel')}>
                <input
                  id="pn-size"
                  type="number"
                  min={6}
                  max={36}
                  value={options.fontSize}
                  onChange={(event) => updateOptions({ fontSize: Number(event.target.value) })}
                  className={inputClass}
                />
              </Field>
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
            <SchematicPage label={t('previewLabel')} text={sample} position={options.position} />
          </div>
        );
      }}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}

type WatermarkOptions = {
  text: string;
  pages: string;
  opacity: number;
  fontSize: number;
  angle: number;
  color: string;
};

export function WatermarkPdfTool() {
  const t = useTranslations('PdfTools.watermark');
  const common = useTranslations('PdfTools');

  return (
    <JobTool<WatermarkOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{
        text: '',
        pages: '1',
        opacity: 0.18,
        fontSize: 48,
        angle: 45,
        color: '#5b6b70',
      }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        return { ...current, pages: pageCount > 0 ? '1-' + pageCount : '1' };
      }}
      validate={(files, options) => {
        const pageCount = files[0]?.info.pageCount ?? 0;
        if (!options.text.trim()) return t('textRequired');
        if (options.text.length > 120) return t('textTooLong');
        try {
          parsePageSelection(options.pages, pageCount);
        } catch {
          return common('validation.invalidRange', { count: pageCount });
        }
        if (
          options.fontSize < 8 ||
          options.fontSize > 140 ||
          options.angle < -90 ||
          options.angle > 90
        ) {
          return common('validation.invalidSettings');
        }
        return null;
      }}
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'watermark', ...options },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_12rem]">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field id="wm-text" label={t('textLabel')} hint={t('textHint')}>
                <input
                  id="wm-text"
                  type="text"
                  maxLength={120}
                  value={options.text}
                  onChange={(event) => updateOptions({ text: event.target.value })}
                  className={inputClass}
                  placeholder={t('textPlaceholder')}
                />
              </Field>
            </div>
            <Field id="wm-size" label={t('sizeLabel')}>
              <input
                id="wm-size"
                type="range"
                min={12}
                max={120}
                step={1}
                value={options.fontSize}
                onChange={(event) => updateOptions({ fontSize: Number(event.target.value) })}
                className="mt-3 w-full accent-primary"
              />
              <p className="mt-1 text-xs text-muted-foreground">{options.fontSize} pt</p>
            </Field>
            <Field id="wm-angle" label={t('angleLabel')}>
              <input
                id="wm-angle"
                type="range"
                min={-90}
                max={90}
                step={5}
                value={options.angle}
                onChange={(event) => updateOptions({ angle: Number(event.target.value) })}
                className="mt-3 w-full accent-primary"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {t('angleValue', { angle: options.angle })}
              </p>
            </Field>
            <Field id="wm-opacity" label={t('opacityLabel')}>
              <input
                id="wm-opacity"
                type="range"
                min={0.05}
                max={0.8}
                step={0.01}
                value={options.opacity}
                onChange={(event) => updateOptions({ opacity: Number(event.target.value) })}
                className="mt-3 w-full accent-primary"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {Math.round(options.opacity * 100)}%
              </p>
            </Field>
            <Field id="wm-color" label={t('colorLabel')}>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="wm-color"
                  type="color"
                  value={options.color}
                  onChange={(event) => updateOptions({ color: event.target.value })}
                  className="h-11 w-16 cursor-pointer rounded-control border border-border bg-background p-1"
                />
                <span className="text-xs text-muted-foreground">{options.color}</span>
              </div>
            </Field>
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
          <SchematicPage
            label={t('previewLabel')}
            text={options.text || t('previewLabel')}
            watermark={{
              angle: options.angle,
              opacity: options.opacity,
              color: options.color,
              fontSize: options.fontSize,
            }}
          />
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}

type ProtectOptions = {
  userPassword: string;
  confirmPassword: string;
  ownerPassword: string;
  allowPrinting: boolean;
  allowCopying: boolean;
  allowModifying: boolean;
};

export function ProtectPdfTool() {
  const t = useTranslations('PdfTools.protect');

  return (
    <JobTool<ProtectOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{
        userPassword: '',
        confirmPassword: '',
        ownerPassword: '',
        allowPrinting: true,
        allowCopying: true,
        allowModifying: false,
      }}
      inspect={inspectPdfFile}
      validate={(_files, options) => {
        if (options.userPassword.length < 4) return t('passwordTooShort');
        if (options.userPassword !== options.confirmPassword) return t('passwordMismatch');
        return null;
      }}
      execute={(files, options, context) =>
        runPdfJob(
          {
            kind: 'protect',
            userPassword: options.userPassword,
            ownerPassword: options.ownerPassword,
            allowPrinting: options.allowPrinting,
            allowCopying: options.allowCopying,
            allowModifying: options.allowModifying,
          },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="protect-password" label={t('passwordLabel')} hint={t('passwordHint')}>
                <input
                  id="protect-password"
                  type="password"
                  autoComplete="new-password"
                  value={options.userPassword}
                  onChange={(event) => updateOptions({ userPassword: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field id="protect-confirm" label={t('confirmLabel')}>
                <input
                  id="protect-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={options.confirmPassword}
                  onChange={(event) => updateOptions({ confirmPassword: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field id="protect-owner" label={t('ownerLabel')} hint={t('ownerHint')}>
                  <input
                    id="protect-owner"
                    type="password"
                    autoComplete="new-password"
                    value={options.ownerPassword}
                    onChange={(event) => updateOptions({ ownerPassword: event.target.value })}
                    className={inputClass}
                  />
                </Field>
              </div>
            </div>

            <fieldset className="rounded-control border border-border bg-surface p-4">
              <legend className="px-1 text-sm font-medium text-foreground">
                {t('permissionsLabel')}
              </legend>
              <div className="mt-2 grid gap-3">
                <Toggle
                  checked={options.allowPrinting}
                  onChange={(allowPrinting) => updateOptions({ allowPrinting })}
                  label={t('allowPrinting')}
                />
                <Toggle
                  checked={options.allowCopying}
                  onChange={(allowCopying) => updateOptions({ allowCopying })}
                  label={t('allowCopying')}
                />
                <Toggle
                  checked={options.allowModifying}
                  onChange={(allowModifying) => updateOptions({ allowModifying })}
                  label={t('allowModifying')}
                />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {t('permissionsHint')}
              </p>
            </fieldset>

            <p className="rounded-control border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
              {t('recoveryWarning')}
            </p>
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

type UnlockOptions = { password: string };

export function UnlockPdfTool() {
  const t = useTranslations('PdfTools.unlock');

  return (
    <JobTool<UnlockOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      allowEncrypted
      initialOptions={{ password: '' }}
      inspect={inspectPdfFile}
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'unlock', password: options.password },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions, files, pageCount }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-4">
            <Field id="unlock-password" label={t('passwordLabel')} hint={t('passwordHint')}>
              <input
                id="unlock-password"
                type="password"
                autoComplete="current-password"
                value={options.password}
                onChange={(event) => updateOptions({ password: event.target.value })}
                className={inputClass}
              />
            </Field>
            <p className="rounded-control border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
              {t('note')}
            </p>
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

type MetadataOptions = { metadata: PdfMetadata };

export function MetadataPdfTool() {
  const t = useTranslations('PdfTools.metadata');

  return (
    <JobTool<MetadataOptions>
      accept={PDF_ACCEPT}
      maxBytes={PDF_MAX_BYTES}
      initialOptions={{ metadata: EMPTY_METADATA }}
      inspect={inspectPdfFile}
      syncOptions={(files, current) => {
        const metadata = files[0]?.info.metadata;
        return metadata ? { ...current, metadata: { ...metadata } } : current;
      }}
      execute={(files, options, context) =>
        runPdfJob(
          { kind: 'metadata', metadata: options.metadata },
          toJobFiles(files),
          context.onProgress,
          context.signal,
        )
      }
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ['title', t('titleLabel'), t('titleHint')],
              ['author', t('authorLabel'), ''],
              ['subject', t('subjectLabel'), ''],
              ['keywords', t('keywordsLabel'), t('keywordsHint')],
              ['creator', t('creatorLabel'), ''],
              ['producer', t('producerLabel'), ''],
            ] as const
          ).map(([key, label, hint]) => (
            <div key={key} className={key === 'title' || key === 'subject' ? 'sm:col-span-2' : ''}>
              <Field id={`metadata-${key}`} label={label} hint={hint || undefined}>
                <input
                  id={`metadata-${key}`}
                  type="text"
                  value={options.metadata[key]}
                  onChange={(event) =>
                    updateOptions({
                      metadata: { ...options.metadata, [key]: event.target.value },
                    })
                  }
                  className={inputClass}
                />
              </Field>
            </div>
          ))}
          <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">
            {t('clearHint')}
          </p>
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
    />
  );
}
