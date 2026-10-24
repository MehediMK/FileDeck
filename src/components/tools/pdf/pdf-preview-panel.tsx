'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { drawPageThumbnail } from '@/lib/pdf-render';

type PdfPreviewPanelProps = {
  file: File;
  pageCount: number;
  thumbnailWidth?: number;
  thumbnailHeight?: number;
  previewMaxWidth?: number;
  previewMaxHeight?: number;
};

/**
 * Reusable page-preview panel: a scrollable sidebar of page thumbnails plus a
 * large canvas showing the selected page. Drop this into any PDF tool's
 * `renderOptions` to give users a live preview of the source PDF.
 */
export function PdfPreviewPanel({
  file,
  pageCount,
  thumbnailWidth = 120,
  thumbnailHeight = 168,
  previewMaxWidth = 420,
  previewMaxHeight = 580,
}: PdfPreviewPanelProps) {
  const t = useTranslations('PdfTools.preview');
  const [selectedPage, setSelectedPage] = useState(1);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const previewAbortRef = useRef<AbortController | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const thumbnailRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const [renderVersion, setRenderVersion] = useState(0);

  useEffect(() => {
    return () => {
      previewAbortRef.current?.abort();
    };
  }, []);

  // Re-render thumbnails and preview whenever the canvases mount or selection changes
  useEffect(() => {
    if (pageCount === 0) return;

    // Render all thumbnails
    for (let i = 1; i <= pageCount; i++) {
      const canvas = thumbnailRefs.current.get(i);
      if (!canvas) continue;
      const controller = new AbortController();
      void drawPageThumbnail(
        file,
        i,
        canvas,
        thumbnailWidth,
        thumbnailHeight,
        controller.signal,
      ).catch(() => {
        // Thumbnail failed, not critical
      });
    }

    // Render main preview for the selected page
    const controller = new AbortController();
    previewAbortRef.current?.abort();
    previewAbortRef.current = controller;
    setIsPreviewing(true);
    const canvas = canvasRef.current;
    if (canvas) {
      void drawPageThumbnail(
        file,
        selectedPage,
        canvas,
        previewMaxWidth,
        previewMaxHeight,
        controller.signal,
      )
        .catch(() => {
          // Preview failed, but that's not critical
        })
        .finally(() => {
          if (previewAbortRef.current === controller) {
            setIsPreviewing(false);
            previewAbortRef.current = null;
          }
        });
    } else {
      setIsPreviewing(false);
      previewAbortRef.current = null;
    }
  }, [
    renderVersion,
    pageCount,
    selectedPage,
    file,
    thumbnailWidth,
    thumbnailHeight,
    previewMaxWidth,
    previewMaxHeight,
  ]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col items-center">
        <canvas
          ref={canvasRef}
          className="max-h-[50vh] w-full max-w-md rounded-card border border-border bg-white"
          style={{ aspectRatio: '1 / 1.414' }}
        />
        {isPreviewing && <p className="mt-2 text-xs text-muted-foreground">{t('loading')}</p>}
      </div>
      <div className="max-h-72 overflow-y-auto">
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSelectedPage(n)}
              className={`flex flex-col items-center rounded-card border p-1 transition-colors ${
                selectedPage === n
                  ? 'border-primary bg-surface-strong'
                  : 'border-border bg-white hover:border-primary/50'
              }`}
            >
              <canvas
                ref={(el) => {
                  if (el) thumbnailRefs.current.set(n, el);
                  else thumbnailRefs.current.delete(n);
                }}
                className="h-16 w-full rounded-card bg-white"
              />
              <span className="mt-1 text-xs text-muted-foreground">{n}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
