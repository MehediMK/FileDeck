'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadBlob, safeBaseName } from '@/lib/download';
import { runImagePaletteJob } from '@/lib/image-job';
import { Field, inputClass } from '../pdf/pdf-fields';
import { FileDrop } from '../file-drop';
import { ToolError, toToolError, type ToolErrorCode } from '@/tools/tool-error';

const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
const MAX_BYTES = 50 * 1024 * 1024;

type Stage = 'input' | 'working' | 'done' | 'error';

export function ColorExtractorTool() {
  const t = useTranslations('ImageTools.colours');
  const commonT = useTranslations('FileTools.workbench');
  const [stage, setStage] = useState<Stage>('input');
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(6);
  const [colors, setColors] = useState<{ hex: string; ratio: number }[]>([]);
  const [copied, setCopied] = useState(false);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const [isWorking, setIsWorking] = useState(false);

  useEffect(() => () => undefined, []);

  function reset() {
    setStage('input');
    setFile(null);
    setColors([]);
    setCopied(false);
    setErrorCode('failed');
  }

  async function analyse(target: File) {
    if (target.size > MAX_BYTES) {
      setErrorCode('tooLarge');
      setStage('error');
      return;
    }
    setFile(target);
    setIsWorking(true);
    try {
      const palette = await runImagePaletteJob(target, count, new AbortController().signal);
      if (palette.length === 0) throw new ToolError('emptyOutput');
      setColors(palette);
      setStage('done');
    } catch (error) {
      setErrorCode(toToolError(error, 'invalidImage').code);
      setStage('error');
    } finally {
      setIsWorking(false);
    }
  }

  const hexList = colors.map((color) => color.hex.toUpperCase()).join(', ');
  const ratios = colors
    .map((color) => `${color.hex.toUpperCase()} ${Math.round(color.ratio * 1000) / 10}%`)
    .join('\n');
  const strongest = colors[0];

  return (
    <div className="grid gap-6" data-testid="colour-extractor">
      <input
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        id="colour-picker"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void analyse(picked);
        }}
      />

      {stage === 'error' ? (
        <div
          role="alert"
          className="rounded-card border border-border bg-card p-6"
          data-testid="colour-error"
        >
          <h2 className="text-lg font-semibold text-foreground">{commonT('errorTitle')}</h2>
          <p
            data-testid="colour-error-code"
            className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground"
          >
            {errorCode}
          </p>
          <button type="button" onClick={reset} className={buttonClass('secondary', 'mt-4')}>
            {commonT('retry')}
          </button>
        </div>
      ) : (
        <>
          <FileDrop
            accept={IMAGE_ACCEPT}
            title={t('dropTitle')}
            hint={t('dropHint')}
            buttonLabel={t('chooseFile')}
            activeLabel={t('dropActive')}
            onFile={(file) => void analyse(file)}
          />
          {file && (
            <Field id="colour-count" label={t('countLabel')} hint={t('countHint')}>
              <input
                id="colour-count"
                type="range"
                min={3}
                max={10}
                value={count}
                onChange={(event) => setCount(Number(event.target.value))}
                className="mt-3 w-full accent-primary"
                disabled={isWorking}
              />
              <p className="mt-1 text-xs text-muted-foreground">{count}</p>
            </Field>
          )}
          {isWorking && (
            <div
              role="status"
              className="rounded-card border border-border bg-card p-6 text-center"
              data-testid="colour-working"
            >
              <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
              <h2 className="mt-4 text-lg font-semibold text-foreground">
                {commonT('workingTitle')}
              </h2>
            </div>
          )}
          {stage === 'done' && colors.length > 0 && (
            <div
              role="status"
              data-testid="colour-done"
              className="rounded-card border border-border bg-card p-5"
            >
              <h2 className="text-lg font-semibold text-foreground">{commonT('doneTitle')}</h2>
              {strongest && (
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {t('dominant', {
                    hex: strongest.hex.toUpperCase(),
                    ratio: Math.round(strongest.ratio * 1000) / 10,
                  })}
                </p>
              )}
              <ul className="mt-4 flex flex-wrap gap-3">
                {colors.map((color) => (
                  <li key={color.hex} className="grid justify-items-center gap-1">
                    <span
                      data-testid="colour-swatch"
                      className="size-14 rounded-control border border-border"
                      style={{ backgroundColor: color.hex }}
                    />
                    <span className="font-mono text-xs text-foreground">
                      {color.hex.toUpperCase()}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {Math.round(color.ratio * 1000) / 10}%
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(hexList).then(
                      () => {
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1600);
                      },
                      () => setCopied(false),
                    );
                  }}
                  className={buttonClass('secondary')}
                  data-testid="colour-copy"
                >
                  {copied ? commonT('copied') : t('copy')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([ratios], { type: 'text/plain;charset=utf-8' }),
                      'palette.txt',
                    )
                  }
                  className={buttonClass('secondary')}
                >
                  {commonT('download')}
                </button>
                <button type="button" onClick={reset} className={buttonClass('secondary')}>
                  {commonT('startOver')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function ImageBase64Tool() {
  const t = useTranslations('ImageTools.base64');
  const commonT = useTranslations('FileTools.workbench');
  const [file, setFile] = useState<File | null>(null);
  const [dataUri, setDataUri] = useState('');
  const [pureBase64, setPureBase64] = useState('');
  const [copied, setCopied] = useState(false);
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const pickerRef = useRef<HTMLInputElement>(null);

  function reset() {
    setFile(null);
    setDataUri('');
    setPureBase64('');
    setCopied(false);
    setErrorCode('failed');
  }

  async function convert(target: File) {
    if (target.size > MAX_BYTES) {
      setErrorCode('tooLarge');
      return;
    }
    setFile(target);
    try {
      const buffer = await target.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      const chunk = 0x8000;
      for (let index = 0; index < bytes.length; index += chunk) {
        binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
      }
      const base64 = btoa(binary);
      setPureBase64(base64);
      setDataUri(`data:${target.type || 'application/octet-stream'};base64,${base64}`);
    } catch {
      setErrorCode('failed');
    } finally {
      /* conversion finished */
    }
  }

  return (
    <div className="grid gap-6" data-testid="image-base64">
      <input
        ref={pickerRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) void convert(picked);
        }}
      />
      {!file ? (
        <>
          <FileDrop
            accept={IMAGE_ACCEPT}
            title={t('dropTitle')}
            hint={t('dropHint')}
            buttonLabel={t('chooseFile')}
            activeLabel={t('dropActive')}
            onFile={(file) => void convert(file)}
          />
          {errorCode === 'tooLarge' && (
            <p role="alert" className="text-sm text-danger">
              {commonT('tooLargeHint', { max: 50 })}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="flex items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            <span className="truncate">
              {file.name} · {new Intl.NumberFormat().format(Math.round(dataUri.length / 1024))} KB
            </span>
            <button
              type="button"
              onClick={reset}
              className="shrink-0 text-sm font-medium text-primary hover:underline"
            >
              {commonT('startOver')}
            </button>
          </p>
          <label
            className="block text-sm font-medium text-foreground"
            htmlFor="image-base64-output"
          >
            {t('outputLabel')}
          </label>
          <textarea
            id="image-base64-output"
            readOnly
            value={dataUri}
            rows={8}
            className={`${inputClass} font-mono text-xs break-all`}
            data-testid="image-base64-output"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(dataUri).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1600);
                });
              }}
              className={buttonClass('primary')}
              data-testid="image-base64-copy"
            >
              {copied ? commonT('copied') : t('copyUri')}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  new Blob([pureBase64], { type: 'text/plain;charset=utf-8' }),
                  `${safeBaseName(file.name)}.base64`,
                )
              }
              className={buttonClass('secondary')}
            >
              {commonT('download')}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">{t('note')}</p>
        </>
      )}
    </div>
  );
}
