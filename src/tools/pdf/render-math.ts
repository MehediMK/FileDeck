import { ToolError } from '@/tools/tool-error';

export const MAX_RENDER_PIXELS = 40_000_000;
export const MAX_RENDER_SIDE = 16_384;

export type RenderSize = { width: number; height: number; scale: number };

/** Fits a requested scale into safe canvas limits, or rejects absurd pages. */
export function safeCanvasSize(
  pageWidth: number,
  pageHeight: number,
  requestedScale: number,
): RenderSize {
  if (
    !Number.isFinite(pageWidth) ||
    !Number.isFinite(pageHeight) ||
    !Number.isFinite(requestedScale) ||
    pageWidth <= 0 ||
    pageHeight <= 0 ||
    requestedScale <= 0
  ) {
    throw new ToolError('invalidRange');
  }

  let scale = requestedScale;
  let width = Math.ceil(pageWidth * scale);
  let height = Math.ceil(pageHeight * scale);
  const pixelRatio = Math.sqrt(MAX_RENDER_PIXELS / (width * height));
  const sideRatio = Math.min(MAX_RENDER_SIDE / width, MAX_RENDER_SIDE / height);

  if (pixelRatio < 1 || sideRatio < 1) {
    scale *= Math.min(pixelRatio, sideRatio);
    width = Math.ceil(pageWidth * scale);
    height = Math.ceil(pageHeight * scale);
  }

  if (width < 1 || height < 1) throw new ToolError('invalidRange');
  return { width, height, scale };
}

export function dpiToScale(dpi: number): number {
  if (!Number.isFinite(dpi) || dpi < 36 || dpi > 600) throw new ToolError('invalidRange');
  return dpi / 72;
}

export function outputBaseName(name: string): string {
  const withoutExtension = name.replace(/\.[^.]+$/, '');
  const safe = withoutExtension
    .normalize('NFKD')
    .replace(/[^\w-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return safe || 'document';
}
