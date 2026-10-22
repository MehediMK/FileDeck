'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { drawPdfPreview } from '@/lib/pdf-render';

type PdfPagePreviewProps = {
  file: File;
};

export function PdfPagePreview({ file }: PdfPagePreviewProps) {
  const t = useTranslations('PdfTools.preview');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new AbortController();
    setState('loading');

    void drawPdfPreview(file, canvas, 320, 440, controller.signal).then(
      () => {
        if (!controller.signal.aborted) setState('ready');
      },
      () => {
        if (!controller.signal.aborted) setState('error');
      },
    );

    return () => controller.abort();
  }, [file]);

  return (
    <figure>
      <div className="relative mx-auto flex min-h-40 w-full max-w-56 items-center justify-center overflow-hidden rounded-[2px] border border-border bg-white shadow-sm">
        <canvas
          ref={canvasRef}
          aria-label={t('pagePreview')}
          className={`h-auto w-full ${state === 'ready' ? 'block' : 'hidden'}`}
        />
        {state !== 'ready' ? (
          <p className="p-4 text-center text-xs text-muted-foreground">
            {state === 'loading' ? t('loading') : t('unavailable')}
          </p>
        ) : null}
      </div>
      <figcaption className="mt-2 text-center text-xs text-muted-foreground">
        {t('firstPage')}
      </figcaption>
    </figure>
  );
}
