'use client';

import { useTranslations } from 'next-intl';
import { safeBaseName } from '@/lib/download';
import {
  inspectImageFile,
  runImageBatchJob,
  runImageJob,
  type ImageJobInput,
} from '@/lib/image-job';
import { JobTool, type JobFile } from '@/components/tools/job-tool';
import {
  formatForFile,
  imageExtension,
  type ImageDimensions,
  type ImageFormat,
} from '@/tools/image/geometry';
import { ToolError } from '@/tools/tool-error';
import { Field, Toggle, inputClass, selectClass } from '../pdf/pdf-fields';

type SliderFieldProps = {
  id: string;
  label: string;
  hint?: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
};

function SliderField({
  id,
  label,
  hint,
  min,
  max,
  step,
  value,
  format,
  onChange,
}: SliderFieldProps) {
  return (
    <Field id={id} label={label} hint={hint}>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-valuetext={format ? format(value) : undefined}
        className="mt-3 w-full accent-primary"
      />
      {format && <p className="mt-1 text-xs text-muted-foreground">{format(value)}</p>}
    </Field>
  );
}

const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
const IMAGE_MAX_BYTES = 50 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40_000_000;

function outputName(file: File, suffix: string, format: ImageFormat): string {
  return `${safeBaseName(file.name)}${suffix}.${imageExtension(format)}`;
}

function sourceFormatOf(file: File): ImageFormat {
  return formatForFile(file.type);
}

type QualityFile = { file: File };

function amountLabel(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** Shared JobTool wrapper guard: at least one file with inspected dimensions. */
function requireDimensions(
  files: { info: { width?: number; height?: number } }[],
): ImageDimensions {
  const info = files[0]?.info;
  if (!info?.width || !info.height) throw new ToolError('invalidImage');
  return { width: info.width, height: info.height };
}

export function TextImageTool() {
  const t = useTranslations('ImageTools.text');
  const common = useTranslations('ImageTools');

  return (
    <JobTool<{
      text: string;
      fontSize: number;
      color: string;
      position: 'top' | 'center' | 'bottom';
    }>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ text: '', fontSize: 48, color: '#ffffff', position: 'bottom' }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(_files, options) => (options.text.trim() ? null : t('textRequired'))}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const source = requireDimensions(files);
        void source;
        const format = sourceFormatOf(first.file);
        const result = await runImageJob(
          first.file,
          {
            kind: 'edit-text',
            text: options.text,
            fontSize: Math.min(160, Math.max(12, Math.round(options.fontSize))),
            color: options.color,
            position: options.position,
            format,
            quality: 0.92,
          },
          context.onProgress,
          context.signal,
        );
        return [{ name: outputName(first.file, '-text', format), blob: result.blob }];
      }}
      renderOptions={({ files, options, updateOptions }) => {
        const info = files[0]?.info;
        void info;
        return (
          <div className="grid gap-5 lg:grid-cols-[1fr_12rem]">
            <div className="grid gap-5">
              <Field id="image-text-value" label={t('textLabel')} hint={t('textHint')}>
                <textarea
                  id="image-text-value"
                  value={options.text}
                  onChange={(event) => updateOptions({ text: event.target.value })}
                  rows={3}
                  className={`${inputClass} mt-2`}
                />
              </Field>
              <fieldset>
                <legend className="text-sm font-medium text-foreground">
                  {t('positionLabel')}
                </legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {(['top', 'center', 'bottom'] as const).map((position) => (
                    <label
                      key={position}
                      className={`flex cursor-pointer items-center gap-3 rounded-control border p-3 text-sm ${
                        options.position === position
                          ? 'border-primary bg-primary/5'
                          : 'border-border bg-background hover:bg-surface'
                      }`}
                    >
                      <input
                        type="radio"
                        name="image-text-position"
                        checked={options.position === position}
                        onChange={() => updateOptions({ position })}
                        className="accent-primary"
                      />
                      {t(`position.${position}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <div className="grid gap-5">
              <SliderField
                id="image-text-size"
                label={t('sizeLabel')}
                min={12}
                max={160}
                step={4}
                value={options.fontSize}
                format={(value) => `${value} px`}
                onChange={(value) => updateOptions({ fontSize: value })}
              />
              <Field id="image-text-color" label={common('colorLabel')}>
                <input
                  id="image-text-color"
                  type="color"
                  value={options.color}
                  onChange={(event) => updateOptions({ color: event.target.value })}
                  className="mt-2 h-10 w-full rounded-control border border-border bg-background"
                />
              </Field>
            </div>
          </div>
        );
      }}
    />
  );
}

export function BorderImageTool() {
  const t = useTranslations('ImageTools.border');
  const common = useTranslations('ImageTools');

  return (
    <JobTool<{ width: number; color: string }>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ width: 24, color: '#0f766e' }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(_files, options) =>
        options.width >= 1 && options.width <= 200 ? null : common('errors.invalidSettings')
      }
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const format = sourceFormatOf(first.file);
        const result = await runImageJob(
          first.file,
          {
            kind: 'edit-border',
            width: Math.round(Math.min(200, Math.max(1, options.width))),
            color: options.color,
            format,
            quality: 0.92,
          },
          context.onProgress,
          context.signal,
        );
        return [{ name: outputName(first.file, '-border', format), blob: result.blob }];
      }}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5 lg:grid-cols-[1fr_12rem]">
          <SliderField
            id="image-border-width"
            label={t('widthLabel')}
            min={1}
            max={200}
            step={1}
            value={options.width}
            format={(value) => `${value} px`}
            onChange={(value) => updateOptions({ width: value })}
          />
          <Field id="image-border-color" label={common('colorLabel')}>
            <input
              id="image-border-color"
              type="color"
              value={options.color}
              onChange={(event) => updateOptions({ color: event.target.value })}
              className="mt-2 h-10 w-full rounded-control border border-border bg-background"
            />
          </Field>
        </div>
      )}
    />
  );
}

export function RoundedImageTool() {
  const t = useTranslations('ImageTools.round');

  return (
    <JobTool<{ radius: number }>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ radius: 12 }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(_files, options) =>
        options.radius >= 0 && options.radius <= 50 ? null : t('invalidRadius')
      }
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const result = await runImageJob(
          first.file,
          { kind: 'edit-round', radius: options.radius, format: 'png', quality: 0.92 },
          context.onProgress,
          context.signal,
        );
        return [{ name: outputName(first.file, '-rounded', 'png'), blob: result.blob }];
      }}
      renderOptions={({ options, updateOptions }) => (
        <SliderField
          id="image-round-radius"
          label={t('radiusLabel')}
          min={0}
          max={50}
          step={1}
          value={options.radius}
          format={amountLabel}
          onChange={(value) => updateOptions({ radius: value })}
        />
      )}
    />
  );
}

type EffectsOptions = {
  grayscale: boolean;
  sepia: boolean;
  invert: boolean;
  brightness: number;
  contrast: number;
  saturation: number;
};

export function EffectsImageTool() {
  const t = useTranslations('ImageTools.effects');

  return (
    <JobTool<EffectsOptions>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{
        grayscale: false,
        sepia: false,
        invert: false,
        brightness: 1,
        contrast: 1,
        saturation: 1,
      }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={() => null}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const format = sourceFormatOf(first.file);
        const result = await runImageJob(
          first.file,
          { kind: 'edit-effects', ...options, format, quality: 0.92 },
          context.onProgress,
          context.signal,
        );
        return [{ name: outputName(first.file, '-effects', format), blob: result.blob }];
      }}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="grid gap-3">
            {(
              [
                ['grayscale', 'grayscale'],
                ['sepia', 'sepia'],
                ['invert', 'invert'],
              ] as const
            ).map(([key, label]) => (
              <Toggle
                key={key}
                checked={options[key]}
                onChange={(checked) => updateOptions({ [key]: checked } as Partial<EffectsOptions>)}
                label={t(label)}
              />
            ))}
          </div>
          <div className="grid gap-5">
            <SliderField
              id="image-effects-brightness"
              label={t('brightness')}
              min={0.1}
              max={2}
              step={0.05}
              value={options.brightness}
              format={amountLabel}
              onChange={(value) => updateOptions({ brightness: value })}
            />
            <SliderField
              id="image-effects-contrast"
              label={t('contrast')}
              min={0.1}
              max={2}
              step={0.05}
              value={options.contrast}
              format={amountLabel}
              onChange={(value) => updateOptions({ contrast: value })}
            />
            <SliderField
              id="image-effects-saturation"
              label={t('saturation')}
              min={0}
              max={3}
              step={0.05}
              value={options.saturation}
              format={amountLabel}
              onChange={(value) => updateOptions({ saturation: value })}
            />
          </div>
        </div>
      )}
    />
  );
}

type TransparencyOptions = {
  mode: 'opacity' | 'chroma';
  opacity: number;
  color: string;
  tolerance: number;
};

export function TransparencyImageTool() {
  const t = useTranslations('ImageTools.transparency');
  const common = useTranslations('ImageTools');

  return (
    <JobTool<TransparencyOptions>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ mode: 'opacity', opacity: 0.5, color: '#ffffff', tolerance: 40 }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(_files, options) =>
        options.mode === 'chroma' && options.tolerance < 1 ? t('toleranceRequired') : null
      }
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const result = await runImageJob(
          first.file,
          {
            kind: 'edit-transparency',
            mode: options.mode,
            opacity: options.opacity,
            color: options.color,
            tolerance: Math.round(options.tolerance),
            format: options.mode === 'chroma' ? 'png' : sourceFormatOf(first.file),
            quality: 0.92,
          },
          context.onProgress,
          context.signal,
        );
        const format = options.mode === 'chroma' ? 'png' : sourceFormatOf(first.file);
        return [{ name: outputName(first.file, '-alpha', format), blob: result.blob }];
      }}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5">
          <fieldset>
            <legend className="text-sm font-medium text-foreground">{t('modeLabel')}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {(['opacity', 'chroma'] as const).map((mode) => (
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
                    name="transparency-mode"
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
          {options.mode === 'opacity' ? (
            <SliderField
              id="transparency-opacity"
              label={t('opacityLabel')}
              min={0.05}
              max={1}
              step={0.05}
              value={options.opacity}
              format={amountLabel}
              onChange={(value) => updateOptions({ opacity: value })}
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="transparency-color" label={t('colorLabel')} hint={t('colorHint')}>
                <input
                  id="transparency-color"
                  type="color"
                  value={options.color}
                  onChange={(event) => updateOptions({ color: event.target.value })}
                  className="mt-2 h-10 w-full rounded-control border border-border bg-background"
                />
              </Field>
              <SliderField
                id="transparency-tolerance"
                label={t('toleranceLabel')}
                min={1}
                max={150}
                step={1}
                value={options.tolerance}
                format={(value) => `${value}`}
                onChange={(value) => updateOptions({ tolerance: value })}
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">{common('transparencyNote')}</p>
        </div>
      )}
    />
  );
}

export function MemeTool() {
  const t = useTranslations('ImageTools.meme');

  return (
    <JobTool<{ topText: string; bottomText: string }>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ topText: '', bottomText: '' }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(_files, options) =>
        options.topText.trim() || options.bottomText.trim() ? null : t('textRequired')
      }
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const format = sourceFormatOf(first.file);
        const result = await runImageJob(
          first.file,
          {
            kind: 'edit-meme',
            topText: options.topText,
            bottomText: options.bottomText,
            format,
            quality: 0.92,
          },
          context.onProgress,
          context.signal,
        );
        return [{ name: outputName(first.file, '-meme', format), blob: result.blob }];
      }}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="meme-top" label={t('topLabel')} hint={t('textHint')}>
            <textarea
              id="meme-top"
              value={options.topText}
              onChange={(event) => updateOptions({ topText: event.target.value })}
              rows={2}
              className={`${inputClass} mt-2`}
            />
          </Field>
          <Field id="meme-bottom" label={t('bottomLabel')} hint={t('textHint')}>
            <textarea
              id="meme-bottom"
              value={options.bottomText}
              onChange={(event) => updateOptions({ bottomText: event.target.value })}
              rows={2}
              className={`${inputClass} mt-2`}
            />
          </Field>
        </div>
      )}
    />
  );
}

export function UpscaleImageTool() {
  const t = useTranslations('ImageTools.upscale');

  return (
    <JobTool<{ scale: 2 | 3; format: ImageFormat; quality: number }>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ scale: 2, format: 'jpeg', quality: 0.9 }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(files, options) => {
        try {
          const source = requireDimensions(files);
          if (source.width * options.scale * (source.height * options.scale) > MAX_IMAGE_PIXELS) {
            return t('tooLarge');
          }
          return null;
        } catch {
          return t('sourceRequired');
        }
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const result = await runImageJob(
          first.file,
          {
            kind: 'edit-upscale',
            scale: options.scale,
            format: options.format,
            quality: options.format === 'png' ? 0.92 : options.quality,
          },
          context.onProgress,
          context.signal,
        );
        return [
          { name: outputName(first.file, `-${options.scale}x`, options.format), blob: result.blob },
        ];
      }}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="upscale-scale" label={t('scaleLabel')}>
            <select
              id="upscale-scale"
              value={options.scale}
              onChange={(event) => updateOptions({ scale: Number(event.target.value) as 2 | 3 })}
              className={selectClass}
            >
              <option value="2">2×</option>
              <option value="3">3×</option>
            </select>
          </Field>
          <Field id="upscale-format" label={t('formatLabel')}>
            <select
              id="upscale-format"
              value={options.format}
              onChange={(event) => updateOptions({ format: event.target.value as ImageFormat })}
              className={selectClass}
            >
              <option value="jpeg">JPG</option>
              <option value="png">PNG</option>
              <option value="webp">WebP</option>
            </select>
          </Field>
          {options.format !== 'png' && (
            <SliderField
              id="upscale-quality"
              label={t('qualityLabel')}
              min={0.5}
              max={0.98}
              step={0.02}
              value={options.quality}
              format={amountLabel}
              onChange={(value) => updateOptions({ quality: value })}
            />
          )}
        </div>
      )}
    />
  );
}

type CombineOptions = { gap: number; format: ImageFormat };
type CollageOptions = {
  columns: 2 | 3;
  gap: number;
  background: string;
  format: ImageFormat;
};

function pickBase(files: JobToolFileList): string {
  const first = files[0];
  return first ? safeBaseName(first.file.name) : 'images';
}

type JobToolFileList = JobFile[];

function toJobInputs(files: JobToolFileList): ImageJobInput[] {
  return files.map((entry) => ({ name: entry.file.name, file: entry.file }));
}

export function CombineImagesTool() {
  const t = useTranslations('ImageTools.combine');

  return (
    <JobTool<CombineOptions>
      accept={IMAGE_ACCEPT}
      multiple
      maxFiles={10}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ gap: 12, format: 'jpeg' }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(files) => {
        if (files.length < 2) return t('needTwo');
        if (files.length > 10) return t('tooMany');
        return null;
      }}
      execute={async (files, options, context) => {
        const sources: QualityFile[] = files;
        void sources;
        const result = await runImageBatchJob(
          toJobInputs(files),
          { kind: 'combine', gap: options.gap, format: options.format, quality: 0.92 },
          context.onProgress,
          context.signal,
        );
        return [
          {
            name: `${pickBase(files)}-combined.${imageExtension(options.format)}`,
            blob: result.blob,
          },
        ];
      }}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5 sm:grid-cols-3">
          <SliderField
            id="combine-gap"
            label={t('gapLabel')}
            min={0}
            max={64}
            step={1}
            value={options.gap}
            format={(value) => `${value} px`}
            onChange={(value) => updateOptions({ gap: value })}
          />
          <Field id="combine-format" label={t('formatLabel')}>
            <select
              id="combine-format"
              value={options.format}
              onChange={(event) => updateOptions({ format: event.target.value as ImageFormat })}
              className={selectClass}
            >
              <option value="jpeg">JPG</option>
              <option value="png">PNG</option>
              <option value="webp">WebP</option>
            </select>
          </Field>
        </div>
      )}
    />
  );
}

export function CollageTool() {
  const t = useTranslations('ImageTools.collage');

  return (
    <JobTool<CollageOptions>
      accept={IMAGE_ACCEPT}
      multiple
      maxFiles={9}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ columns: 3, gap: 12, background: '#ffffff', format: 'jpeg' }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(files) => {
        if (files.length < 2) return t('needTwo');
        if (files.length > 9) return t('tooMany');
        return null;
      }}
      execute={async (files, options, context) => {
        const result = await runImageBatchJob(
          toJobInputs(files),
          {
            kind: 'collage',
            columns: options.columns,
            gap: options.gap,
            background: options.background,
            format: options.format,
            quality: 0.92,
          },
          context.onProgress,
          context.signal,
        );
        return [
          {
            name: `${pickBase(files)}-collage.${imageExtension(options.format)}`,
            blob: result.blob,
          },
        ];
      }}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="collage-columns" label={t('columnsLabel')}>
            <select
              id="collage-columns"
              value={options.columns}
              onChange={(event) => updateOptions({ columns: Number(event.target.value) as 2 | 3 })}
              className={selectClass}
            >
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
          </Field>
          <SliderField
            id="collage-gap"
            label={t('gapLabel')}
            min={0}
            max={48}
            step={1}
            value={options.gap}
            format={(value) => `${value} px`}
            onChange={(value) => updateOptions({ gap: value })}
          />
          <Field id="collage-background" label={t('backgroundLabel')}>
            <input
              id="collage-background"
              type="color"
              value={options.background}
              onChange={(event) => updateOptions({ background: event.target.value })}
              className="mt-2 h-10 w-full rounded-control border border-border bg-background"
            />
          </Field>
        </div>
      )}
    />
  );
}

export function SplitImageTool() {
  const t = useTranslations('ImageTools.split');

  return (
    <JobTool<{ rows: number; columns: number; format: ImageFormat; quality: number }>
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      initialOptions={{ rows: 2, columns: 2, format: 'jpeg', quality: 0.9 }}
      inspect={inspectImageFile}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      validate={(files, options) => {
        const source = requireDimensionSafe(files);
        if (!source) return t('sourceRequired');
        const rows = Math.floor(options.rows);
        const columns = Math.floor(options.columns);
        if (rows < 1 || columns < 1 || rows * columns < 2) return t('invalidGrid');
        if (rows > source.height || columns > source.width) return t('invalidGrid');
        return null;
      }}
      execute={async (files, options, context) => {
        const first = files[0];
        if (!first) return [];
        const result = await runImageJob(
          first.file,
          {
            kind: 'edit-split',
            rows: Math.floor(options.rows),
            columns: Math.floor(options.columns),
            format: options.format,
            quality: options.format === 'png' ? 0.92 : options.quality,
            baseName: safeBaseName(first.file.name),
          },
          context.onProgress,
          context.signal,
        );
        return [
          {
            name: `${safeBaseName(first.file.name)}-tiles.zip`,
            blob: result.blob,
          },
        ];
      }}
      renderOptions={({ options, updateOptions, files }) => {
        const source = requireDimensionSafe(files);
        return (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id="split-rows"
              label={t('rowsLabel')}
              hint={
                source ? t('gridHint', { width: source.width, height: source.height }) : undefined
              }
            >
              <input
                id="split-rows"
                type="number"
                min={1}
                max={20}
                value={options.rows}
                onChange={(event) => updateOptions({ rows: Number(event.target.value) })}
                className={inputClass}
              />
            </Field>
            <Field id="split-columns" label={t('columnsLabel')}>
              <input
                id="split-columns"
                type="number"
                min={1}
                max={20}
                value={options.columns}
                onChange={(event) => updateOptions({ columns: Number(event.target.value) })}
                className={inputClass}
              />
            </Field>
            <Field id="split-format" label={t('formatLabel')}>
              <select
                id="split-format"
                value={options.format}
                onChange={(event) => updateOptions({ format: event.target.value as ImageFormat })}
                className={selectClass}
              >
                <option value="jpeg">JPG</option>
                <option value="png">PNG</option>
                <option value="webp">WebP</option>
              </select>
            </Field>
            {options.format !== 'png' && options.format !== 'webp' && (
              <SliderField
                id="split-quality"
                label={t('qualityLabel')}
                min={0.5}
                max={0.98}
                step={0.02}
                value={options.quality}
                format={amountLabel}
                onChange={(value) => updateOptions({ quality: value })}
              />
            )}
          </div>
        );
      }}
    />
  );
}

function requireDimensionSafe(files: JobToolFileList): ImageDimensions | null {
  const info = files[0]?.info;
  if (!info?.width || !info.height) return null;
  return { width: info.width, height: info.height };
}
