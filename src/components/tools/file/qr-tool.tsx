'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadBlob } from '@/lib/download';
import {
  canvasToPng,
  DEFAULT_QR_RENDER,
  renderQr,
  type QrErrorLevel,
  type QrRenderOptions,
} from '@/tools/data/qr';
import { toToolError, type ToolErrorCode } from '@/tools/tool-error';
import { Field, selectClass } from '../pdf/pdf-fields';

type Stage = 'input' | 'working' | 'done' | 'error';

export function QrTool() {
  const t = useTranslations('FileTools.qr');
  const errors = useTranslations('FileTools.errors');
  const [text, setText] = useState('');
  const [options, setOptions] = useState<QrRenderOptions>(DEFAULT_QR_RENDER);
  const [stage, setStage] = useState<Stage>('input');
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('failed');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  function updateOptions(patch: Partial<QrRenderOptions>) {
    setOptions((current) => ({ ...current, ...patch }));
  }

  async function generate() {
    if (!text.trim()) return;
    setStage('working');
    const minimum = new Promise<void>((resolve) => window.setTimeout(resolve, 250));
    try {
      const canvas = document.createElement('canvas');
      await renderQr(canvas, text, options);
      const nextFile = await canvasToPng(canvas, 'qr-code.png');
      await minimum;
      if (!mountedRef.current) return;
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const url = URL.createObjectURL(nextFile);
      previewRef.current = url;
      setPreviewUrl(url);
      setFile(nextFile);
      setStage('done');
    } catch (error) {
      if (!mountedRef.current) return;
      setErrorCode(toToolError(error).code);
      setStage('error');
    }
  }

  if (stage === 'working') {
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
        data-testid="qr-working"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{t('workingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('workingHint')}</p>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        data-testid="qr-error"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('errorTitle')}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{errors(errorCode)}</p>
        <button
          type="button"
          onClick={() => setStage('input')}
          className={buttonClass('secondary', 'mt-5')}
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  if (stage === 'done' && file && previewUrl) {
    return (
      <div
        role="status"
        data-testid="qr-done"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('doneTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('doneHint')}</p>
        <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={t('previewAlt')}
            width={220}
            height={220}
            className="h-56 w-56 rounded-control border border-border bg-white p-2"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm break-words text-muted-foreground">{text}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadBlob(file, 'qr-code.png')}
                className={buttonClass('primary')}
                data-testid="qr-download"
              >
                {t('download')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStage('input');
                  setFile(null);
                  if (previewRef.current) URL.revokeObjectURL(previewRef.current);
                  previewRef.current = null;
                  setPreviewUrl(null);
                }}
                className={buttonClass('secondary')}
              >
                {t('edit')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="rounded-card border border-border bg-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">{t('inputLabel')}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('inputHint')}</p>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t('placeholder')}
          dir="auto"
          spellCheck={false}
          maxLength={2000}
          className="mt-4 block min-h-32 w-full resize-y rounded-control border border-border bg-background p-3 font-mono text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
        />
        <p className="mt-1.5 text-xs text-muted-foreground">
          {t('characters', { count: text.length })}
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field id="qr-size" label={t('size')} hint={t('sizeHint')}>
            <select
              id="qr-size"
              value={options.size}
              onChange={(event) => updateOptions({ size: Number(event.target.value) })}
              className={selectClass}
            >
              <option value={256}>{t('sizeSmall')}</option>
              <option value={512}>{t('sizeMedium')}</option>
              <option value={1024}>{t('sizeLarge')}</option>
            </select>
          </Field>
          <Field id="qr-level" label={t('level')} hint={t('levelHint')}>
            <select
              id="qr-level"
              value={options.errorCorrectionLevel}
              onChange={(event) =>
                updateOptions({ errorCorrectionLevel: event.target.value as QrErrorLevel })
              }
              className={selectClass}
            >
              <option value="L">{t('levelLow')}</option>
              <option value="M">{t('levelMedium')}</option>
              <option value="Q">{t('levelQuartile')}</option>
              <option value="H">{t('levelHigh')}</option>
            </select>
          </Field>
        </div>

        <button
          type="button"
          onClick={() => void generate()}
          disabled={!text.trim()}
          className={buttonClass('primary', 'mt-5')}
          data-testid="qr-run"
        >
          {t('runLabel')}
        </button>
      </div>
    </div>
  );
}
