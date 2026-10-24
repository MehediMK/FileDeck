'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PageViewport, PDFDocumentProxy } from 'pdfjs-dist';
import { renderEditorPage } from '@/lib/pdf-editor-render';

type PdfPageCanvasProps = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale?: number;
  loadingLabel: string;
  errorLabel: string;
  className?: string;
  canvasClassName?: string;
  children?: (viewport: PageViewport) => ReactNode;
};

/**
 * Renders one PDF page and gives callers a viewport for absolutely positioned
 * overlays. Canvas sizing stays in CSS so the same coordinates work on phones
 * and desktops.
 */
export function PdfPageCanvas({
  pdf,
  pageNumber,
  scale = 1.4,
  loadingLabel,
  errorLabel,
  className = 'relative mx-auto w-fit max-w-full',
  canvasClassName = 'block h-auto max-h-[55vh] w-auto max-w-full rounded-[2px] border border-border bg-white shadow-sm',
  children,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [preview, setPreview] = useState<{
    pdf: PDFDocumentProxy;
    page: number;
    scale: number;
    viewport: PageViewport | null;
    failed: boolean;
  } | null>(null);

  const current =
    preview && preview.pdf === pdf && preview.page === pageNumber && preview.scale === scale
      ? preview
      : null;
  const viewport = current?.viewport ?? null;
  const failed = current?.failed ?? false;

  useEffect(() => {
    let cancelled = false;
    const scratch = document.createElement('canvas');
    void renderEditorPage(pdf, pageNumber, scratch, scale)
      .then((result) => {
        if (cancelled || !canvasRef.current) return;
        const canvas = canvasRef.current;
        canvas.width = scratch.width;
        canvas.height = scratch.height;
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) {
          setPreview({ pdf, page: pageNumber, scale, viewport: null, failed: true });
          return;
        }
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(scratch, 0, 0);
        setPreview({ pdf, page: pageNumber, scale, viewport: result.viewport, failed: false });
      })
      .catch(() => {
        if (!cancelled) {
          setPreview({ pdf, page: pageNumber, scale, viewport: null, failed: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pdf, pageNumber, scale]);

  return (
    <div className={className}>
      {viewport ? null : (
        <div
          role="status"
          className="flex min-h-64 w-64 max-w-full items-center justify-center rounded-card border border-border bg-card px-4 text-center text-xs text-muted-foreground"
        >
          {failed ? errorLabel : loadingLabel}
        </div>
      )}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`${viewport ? 'block' : 'hidden'} ${canvasClassName}`}
      />
      {viewport && children ? <div className="absolute inset-0">{children(viewport)}</div> : null}
    </div>
  );
}

/** Converts a PDF-space rectangle into percentage CSS positions for an overlay. */
export function pdfRectStyle(
  viewport: PageViewport,
  rect: { x: number; y: number; width: number; height: number },
): CSSProperties {
  const [x1, y1] = viewport.convertToViewportPoint(rect.x, rect.y);
  const [x2, y2] = viewport.convertToViewportPoint(rect.x + rect.width, rect.y + rect.height);
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  return {
    left: `${(left / viewport.width) * 100}%`,
    top: `${(top / viewport.height) * 100}%`,
    width: `${(Math.abs(x2 - x1) / viewport.width) * 100}%`,
    height: `${(Math.abs(y2 - y1) / viewport.height) * 100}%`,
  };
}

/** Converts a pointer event over a scaled canvas into PDF coordinates. */
export function pdfPointFromPointer(
  viewport: PageViewport,
  element: HTMLElement,
  event: { clientX: number; clientY: number },
): { x: number; y: number } {
  const box = element.getBoundingClientRect();
  const viewportX = ((event.clientX - box.left) / box.width) * viewport.width;
  const viewportY = ((event.clientY - box.top) / box.height) * viewport.height;
  const [x, y] = viewport.convertToPdfPoint(viewportX, viewportY);
  return { x, y };
}

export function normalizeRect(
  start: { x: number; y: number },
  end: { x: number; y: number },
): { x: number; y: number; width: number; height: number } {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}
