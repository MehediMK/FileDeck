'use client';

import { useTranslations } from 'next-intl';
import { safeBaseName } from '@/lib/download';
import { inspectImageFile, runImageJob } from '@/lib/image-job';
import { JobTool } from '@/components/tools/job-tool';
import { LocalImage } from '@/components/tools/local-image';
import {
  calculateCrop,
  calculateResize,
  centeredCrop,
  cropForAspect,
  formatForFile,
  heightForWidth,
  imageExtension,
  rotatedDimensions,
  widthForHeight,
  type CropOptions,
  type ImageDimensions,
  type ImageFormat,
  type ResizeOptions,
} from '@/tools/image/geometry';
import { ToolError } from '@/tools/tool-error';
import { Field, Toggle, inputClass, selectClass } from '../pdf/pdf-fields';

const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
const IMAGE_MAX_BYTES = 50 * 1024 * 1024;

function outputName(file: File, suffix: string, format: ImageFormat): string {
  return `${safeBaseName(file.name)}${suffix}.${imageExtension(format)}`;
}

function outputFor(
  file: File,
  blob: Blob,
  suffix: string,
  format: ImageFormat,
): { name: string; blob: Blob } {
  return { name: outputName(file, suffix, format), blob };
}

function dimensionsText(width: number, height: number): string {
  return `${width} × ${height} px`;
}

function SourcePreview({ file, alt }: { file: File; alt: string }) {
  return (
    <LocalImage
      file={file}
      alt={alt}
      className="mx-auto max-h-80 w-auto max-w-full rounded-control border border-border bg-surface object-contain"
    />
  );
}

type ResizeUiOptions = ResizeOptions;

export function ResizeImageTool() {
  const t = useTranslations('ImageTools.resize');
  const common = useTranslations('ImageTools');

  return (
    <JobTool<ResizeUiOptions>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ mode: 'pixels', width: 0, height: 0, percent: 100, lock: true }}
      inspect={inspectImageFile}
      syncOptions={(files, current) => {
        const info = files[0]?.info;
        if (!info?.width || !info.height) return current;
        return {
          ...current,
          width: info.width,
          height: info.height,
          percent: 100,
        };
      }}
      validate={(files, options) => {
        try {
          const file = files[0];
          if (!file?.info.width || !file.info.height) return common('errors.invalidImage');
          calculateResize({ width: file.info.width, height: file.info.height }, options);
          return null;
        } catch (error) {
          return error instanceof ToolError && error.code === 'tooLarge'
            ? common('errors.tooLarge')
            : common('errors.invalidSize');
        }
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first?.info.width || !first.info.height) return [];
        const size = calculateResize(
          { width: first.info.width, height: first.info.height },
          options,
        );
        const result = await runImageJob(
          first.file,
          { kind: 'resize', width: size.width, height: size.height },
          context.onProgress,
          context.signal,
        );
        return [
          outputFor(
            first.file,
            result.blob,
            `-${size.width}x${size.height}`,
            formatForFile(first.file.type),
          ),
        ];
      }}
      renderOptions={({ files, options, updateOptions }) => {
        const info = files[0]?.info;
        const source: ImageDimensions | null =
          info?.width && info.height ? { width: info.width, height: info.height } : null;
        let target: ImageDimensions | null = null;
        try {
          target = source ? calculateResize(source, options) : null;
        } catch {
          target = null;
        }

        function setWidth(width: number) {
          if (options.lock && source) {
            updateOptions({ width, height: heightForWidth(source, width) });
          } else {
            updateOptions({ width });
          }
        }

        function setHeight(height: number) {
          if (options.lock && source) {
            updateOptions({ width: widthForHeight(source, height), height });
          } else {
            updateOptions({ height });
          }
        }

        return (
          <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
            <div className="grid gap-5">
              <fieldset>
                <legend className="text-sm font-medium text-foreground">{t('modeLabel')}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(['pixels', 'percent'] as const).map((mode) => (
                    <label
                      key={mode}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-control border px-3 py-2 text-sm ${
                        options.mode === mode
                          ? 'border-primary bg-primary/5 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:bg-surface'
                      }`}
                    >
                      <input
                        type="radio"
                        name="resize-mode"
                        checked={options.mode === mode}
                        onChange={() => updateOptions({ mode })}
                        className="accent-primary"
                      />
                      {t(`modes.${mode}`)}
                    </label>
                  ))}
                </div>
              </fieldset>

              {options.mode === 'percent' ? (
                <Field id="resize-percent" label={t('percentLabel')}>
                  <div className="mt-2 flex items-center gap-3">
                    <input
                      id="resize-percent"
                      type="range"
                      min={5}
                      max={200}
                      step={5}
                      value={options.percent}
                      onChange={(event) => updateOptions({ percent: Number(event.target.value) })}
                      className="w-full accent-primary"
                    />
                    <input
                      type="number"
                      min={1}
                      max={400}
                      value={options.percent}
                      onChange={(event) => updateOptions({ percent: Number(event.target.value) })}
                      aria-label={t('percentLabel')}
                      className="block w-20 rounded-control border border-border bg-background px-2 py-2 text-sm text-foreground"
                    />
                    <span className="text-sm text-muted-foreground">%</span>
                  </div>
                </Field>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="resize-width" label={t('widthLabel')}>
                      <input
                        id="resize-width"
                        type="number"
                        min={1}
                        value={options.width || ''}
                        onChange={(event) => setWidth(Number(event.target.value))}
                        className={inputClass}
                      />
                    </Field>
                    <Field id="resize-height" label={t('heightLabel')}>
                      <input
                        id="resize-height"
                        type="number"
                        min={1}
                        value={options.height || ''}
                        onChange={(event) => setHeight(Number(event.target.value))}
                        className={inputClass}
                      />
                    </Field>
                  </div>
                  <Toggle
                    checked={options.lock}
                    onChange={(lock) => updateOptions({ lock })}
                    label={t('lockLabel')}
                    hint={t('lockHint')}
                  />
                </>
              )}

              <p className="rounded-control border border-border bg-surface p-3 text-sm text-muted-foreground">
                {source
                  ? t('sourceSize', { dimensions: dimensionsText(source.width, source.height) })
                  : null}
                {target ? (
                  <>
                    {' '}
                    {t('targetSize', { dimensions: dimensionsText(target.width, target.height) })}
                  </>
                ) : null}
              </p>
              {files[0] ? <SourcePreview file={files[0].file} alt={t('previewAlt')} /> : null}
            </div>
            {source ? (
              <div className="rounded-control border border-border bg-surface p-4 text-sm">
                <p className="font-medium text-foreground">{t('previewTitle')}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {target ? dimensionsText(target.width, target.height) : t('invalidSize')}
                </p>
              </div>
            ) : null}
          </div>
        );
      }}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      previewOutputs
    />
  );
}

type CompressUiOptions = {
  quality: number;
  maxWidth: number;
  format: 'jpeg' | 'webp';
};

export function CompressImageTool() {
  const t = useTranslations('ImageTools.compress');
  const common = useTranslations('ImageTools');

  return (
    <JobTool<CompressUiOptions>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ quality: 0.72, maxWidth: 0, format: 'jpeg' }}
      inspect={inspectImageFile}
      validate={(_files, options) => {
        if (options.quality < 0.3 || options.quality > 0.95) return common('errors.invalidSize');
        if (options.maxWidth !== 0 && options.maxWidth < 50) return common('errors.invalidSize');
        return null;
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const result = await runImageJob(
          first.file,
          {
            kind: 'compress',
            quality: options.quality,
            maxWidth: options.maxWidth,
            format: options.format,
          },
          context.onProgress,
          context.signal,
        );
        return [outputFor(first.file, result.blob, '-compressed', options.format)];
      }}
      renderOptions={({ files, options, updateOptions }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="compress-format" label={t('formatLabel')} hint={t('formatHint')}>
                <select
                  id="compress-format"
                  value={options.format}
                  onChange={(event) =>
                    updateOptions({ format: event.target.value as 'jpeg' | 'webp' })
                  }
                  className={selectClass}
                >
                  <option value="jpeg">{t('formats.jpeg')}</option>
                  <option value="webp">{t('formats.webp')}</option>
                </select>
              </Field>
              <Field id="compress-max-width" label={t('maxWidthLabel')} hint={t('maxWidthHint')}>
                <input
                  id="compress-max-width"
                  type="number"
                  min={0}
                  value={options.maxWidth || ''}
                  placeholder={t('originalWidth')}
                  onChange={(event) => updateOptions({ maxWidth: Number(event.target.value) })}
                  className={inputClass}
                />
              </Field>
            </div>

            <Field id="compress-quality" label={t('qualityLabel')} hint={t('qualityHint')}>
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

            {files[0] ? <SourcePreview file={files[0].file} alt={t('previewAlt')} /> : null}
          </div>
          <div className="rounded-control border border-border bg-surface p-4 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">{t('previewTitle')}</p>
            <p className="mt-1 text-xs leading-relaxed">{t('note')}</p>
          </div>
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      previewOutputs
      doneNote={t('doneNote')}
    />
  );
}

type CropUiOptions = CropOptions & { aspect: 'free' | '1:1' | '4:3' | '16:9' };

export function CropImageTool() {
  const t = useTranslations('ImageTools.crop');
  const common = useTranslations('ImageTools');

  return (
    <JobTool<CropUiOptions>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ x: 0, y: 0, width: 0, height: 0, aspect: 'free' }}
      inspect={inspectImageFile}
      syncOptions={(files, current) => {
        const info = files[0]?.info;
        if (!info?.width || !info.height) return current;
        return {
          ...current,
          ...centeredCrop({ width: info.width, height: info.height }, info.width, info.height),
          aspect: 'free',
        };
      }}
      validate={(files, options) => {
        const info = files[0]?.info;
        if (!info?.width || !info.height) return common('errors.invalidImage');
        try {
          calculateCrop({ width: info.width, height: info.height }, options);
          return null;
        } catch {
          return common('errors.invalidCrop');
        }
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first?.info.width || !first.info.height) return [];
        const crop = calculateCrop({ width: first.info.width, height: first.info.height }, options);
        const result = await runImageJob(
          first.file,
          { kind: 'crop', crop },
          context.onProgress,
          context.signal,
        );
        return [
          outputFor(
            first.file,
            result.blob,
            `-cropped-${crop.width}x${crop.height}`,
            formatForFile(first.file.type),
          ),
        ];
      }}
      renderOptions={({ files, options, updateOptions }) => {
        const info = files[0]?.info;
        const source: ImageDimensions | null =
          info?.width && info.height ? { width: info.width, height: info.height } : null;
        let valid = true;
        try {
          if (source) calculateCrop(source, options);
        } catch {
          valid = false;
        }

        function applyAspect(aspect: CropUiOptions['aspect']) {
          if (!source) return;
          if (aspect === 'free') {
            updateOptions({ aspect });
            return;
          }
          const ratio = aspect === '1:1' ? 1 : aspect === '4:3' ? 4 / 3 : 16 / 9;
          updateOptions({ ...cropForAspect(source, ratio), aspect });
        }

        function edit(patch: Partial<CropOptions>) {
          updateOptions({ ...patch, aspect: 'free' });
        }

        return (
          <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
            <div className="grid gap-5">
              <div>
                <p className="text-sm font-medium text-foreground">{t('aspectLabel')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(['free', '1:1', '4:3', '16:9'] as const).map((aspect) => (
                    <button
                      key={aspect}
                      type="button"
                      onClick={() => applyAspect(aspect)}
                      aria-pressed={options.aspect === aspect}
                      className={`inline-flex min-h-9 items-center rounded-control border px-3 text-sm font-medium ${
                        options.aspect === aspect
                          ? 'border-primary bg-primary/5 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:bg-surface'
                      }`}
                    >
                      {t(`aspects.${aspect}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field id="crop-x" label={t('xLabel')}>
                  <input
                    id="crop-x"
                    type="number"
                    min={0}
                    value={options.x}
                    onChange={(event) => edit({ x: Number(event.target.value) })}
                    className={inputClass}
                  />
                </Field>
                <Field id="crop-y" label={t('yLabel')}>
                  <input
                    id="crop-y"
                    type="number"
                    min={0}
                    value={options.y}
                    onChange={(event) => edit({ y: Number(event.target.value) })}
                    className={inputClass}
                  />
                </Field>
                <Field id="crop-width" label={t('widthLabel')}>
                  <input
                    id="crop-width"
                    type="number"
                    min={1}
                    value={options.width}
                    onChange={(event) => edit({ width: Number(event.target.value) })}
                    className={inputClass}
                  />
                </Field>
                <Field id="crop-height" label={t('heightLabel')}>
                  <input
                    id="crop-height"
                    type="number"
                    min={1}
                    value={options.height}
                    onChange={(event) => edit({ height: Number(event.target.value) })}
                    className={inputClass}
                  />
                </Field>
              </div>
              <p className={`text-xs ${valid ? 'text-muted-foreground' : 'text-danger'}`}>
                {valid ? t('cropHint') : common('errors.invalidCrop')}
              </p>
            </div>

            {files[0] && source ? (
              <figure>
                <div
                  className="relative mx-auto w-full max-w-sm overflow-hidden rounded-control border border-border bg-surface"
                  style={{ aspectRatio: `${source.width} / ${source.height}` }}
                >
                  <LocalImage
                    file={files[0].file}
                    alt={t('previewAlt')}
                    className="absolute inset-0 h-full w-full object-fill"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute border-2 border-primary bg-primary/10 shadow-[0_0_0_9999px_rgba(15,23,42,0.42)]"
                    style={{
                      left: `${(options.x / source.width) * 100}%`,
                      top: `${(options.y / source.height) * 100}%`,
                      width: `${(options.width / source.width) * 100}%`,
                      height: `${(options.height / source.height) * 100}%`,
                    }}
                  />
                </div>
                <figcaption className="mt-2 text-center text-xs text-muted-foreground">
                  {t('previewCaption', {
                    dimensions: dimensionsText(options.width, options.height),
                  })}
                </figcaption>
              </figure>
            ) : null}
          </div>
        );
      }}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      previewOutputs
    />
  );
}

type ConvertUiOptions = { format: ImageFormat; quality: number };

export function ConvertImageTool() {
  const t = useTranslations('ImageTools.convert');

  return (
    <JobTool<ConvertUiOptions>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ format: 'jpeg', quality: 0.9 }}
      inspect={inspectImageFile}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const result = await runImageJob(
          first.file,
          { kind: 'convert', format: options.format, quality: options.quality },
          context.onProgress,
          context.signal,
        );
        return [outputFor(first.file, result.blob, '-converted', options.format)];
      }}
      renderOptions={({ files, options, updateOptions }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
          <div className="grid gap-5">
            <Field id="convert-format" label={t('formatLabel')} hint={t('formatHint')}>
              <select
                id="convert-format"
                value={options.format}
                onChange={(event) => updateOptions({ format: event.target.value as ImageFormat })}
                className={selectClass}
              >
                <option value="jpeg">JPG</option>
                <option value="png">PNG</option>
                <option value="webp">WebP</option>
              </select>
            </Field>
            {options.format !== 'png' ? (
              <Field id="convert-quality" label={t('qualityLabel')}>
                <input
                  id="convert-quality"
                  type="range"
                  min={0.3}
                  max={0.98}
                  step={0.02}
                  value={options.quality}
                  onChange={(event) => updateOptions({ quality: Number(event.target.value) })}
                  className="mt-3 w-full accent-primary"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {Math.round(options.quality * 100)}%
                </p>
              </Field>
            ) : (
              <p className="rounded-control border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                {t('pngHint')}
              </p>
            )}
            {options.format === 'jpeg' ? (
              <p className="rounded-control border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                {t('jpegTransparency')}
              </p>
            ) : null}
            {files[0] ? <SourcePreview file={files[0].file} alt={t('previewAlt')} /> : null}
          </div>
          <div className="rounded-control border border-border bg-surface p-4 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">{t('previewTitle')}</p>
            <p className="mt-1 text-xs">
              {t('outputHint', { format: t(`formats.${options.format}`) })}
            </p>
          </div>
        </div>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      previewOutputs
      doneNote={t('doneNote')}
    />
  );
}

type RotateUiOptions = {
  angle: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
  format: ImageFormat;
  quality: number;
};

export function RotateImageTool() {
  const t = useTranslations('ImageTools.rotate');

  return (
    <JobTool<RotateUiOptions>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{
        angle: 90,
        flipHorizontal: false,
        flipVertical: false,
        format: 'jpeg',
        quality: 0.94,
      }}
      inspect={inspectImageFile}
      syncOptions={(files, current) => {
        const first = files[0];
        return first ? { ...current, format: formatForFile(first.file.type) } : current;
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const result = await runImageJob(
          first.file,
          {
            kind: 'rotate',
            angle: options.angle,
            flipHorizontal: options.flipHorizontal,
            flipVertical: options.flipVertical,
            format: options.format,
            quality: options.quality,
          },
          context.onProgress,
          context.signal,
        );
        return [outputFor(first.file, result.blob, '-rotated', options.format)];
      }}
      renderOptions={({ files, options, updateOptions }) => {
        const info = files[0]?.info;
        const source: ImageDimensions | null =
          info?.width && info.height ? { width: info.width, height: info.height } : null;
        const target = source ? rotatedDimensions(source, options.angle) : null;
        return (
          <div className="grid gap-5 lg:grid-cols-[1fr_16rem]">
            <div className="grid gap-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="rotate-angle" label={t('angleLabel')}>
                  <select
                    id="rotate-angle"
                    value={options.angle}
                    onChange={(event) =>
                      updateOptions({ angle: Number(event.target.value) as 0 | 90 | 180 | 270 })
                    }
                    className={selectClass}
                  >
                    <option value={0}>{t('angles.0')}</option>
                    <option value={90}>{t('angles.90')}</option>
                    <option value={180}>{t('angles.180')}</option>
                    <option value={270}>{t('angles.270')}</option>
                  </select>
                </Field>
                <Field id="rotate-format" label={t('formatLabel')}>
                  <select
                    id="rotate-format"
                    value={options.format}
                    onChange={(event) =>
                      updateOptions({ format: event.target.value as ImageFormat })
                    }
                    className={selectClass}
                  >
                    <option value="jpeg">JPG</option>
                    <option value="png">PNG</option>
                    <option value="webp">WebP</option>
                  </select>
                </Field>
              </div>
              <div className="grid gap-3">
                <Toggle
                  checked={options.flipHorizontal}
                  onChange={(flipHorizontal) => updateOptions({ flipHorizontal })}
                  label={t('flipHorizontal')}
                />
                <Toggle
                  checked={options.flipVertical}
                  onChange={(flipVertical) => updateOptions({ flipVertical })}
                  label={t('flipVertical')}
                />
              </div>
              {files[0] ? (
                <div className="flex min-h-48 items-center justify-center overflow-hidden rounded-control border border-border bg-surface p-3">
                  <LocalImage
                    file={files[0].file}
                    alt={t('previewAlt')}
                    className="max-h-72 w-auto max-w-full object-contain transition-transform duration-200"
                    style={{
                      transform: `rotate(${options.angle}deg) scaleX(${
                        options.flipHorizontal ? -1 : 1
                      }) scaleY(${options.flipVertical ? -1 : 1})`,
                    }}
                  />
                </div>
              ) : null}
              <p className="rounded-control border border-border bg-surface p-3 text-sm text-muted-foreground">
                {target
                  ? t('targetSize', {
                      dimensions: dimensionsText(target.width, target.height),
                    })
                  : null}
              </p>
            </div>
            <div className="rounded-control border border-border bg-surface p-4 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">{t('previewTitle')}</p>
              <p className="mt-1 text-xs">{t('previewHint')}</p>
              {options.format !== 'png' ? (
                <div className="mt-3">
                  <label htmlFor="rotate-quality" className="text-xs font-medium text-foreground">
                    {t('qualityLabel')}
                  </label>
                  <input
                    id="rotate-quality"
                    type="range"
                    min={0.4}
                    max={0.98}
                    step={0.02}
                    value={options.quality}
                    onChange={(event) => updateOptions({ quality: Number(event.target.value) })}
                    className="mt-2 w-full accent-primary"
                  />
                  <p className="mt-1 text-xs">
                    {t('qualityHint', { quality: Math.round(options.quality * 100) })}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        );
      }}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('run')}
      previewOutputs
    />
  );
}
