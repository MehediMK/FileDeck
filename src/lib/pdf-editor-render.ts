import type { PageViewport, PDFDocumentProxy } from 'pdfjs-dist';
import { ToolError, toToolError } from '@/tools/tool-error';

export type EditorTextItemInfo = {
  index: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
};

export type EditorPageInfo = {
  pageNumber: number;
  width: number;
  height: number;
  rotation: number;
};

type RawTextItem = {
  str?: string;
  width?: number;
  height?: number;
  transform?: number[];
  fontName?: string;
};

export async function readEditorPageInfo(
  pdf: PDFDocumentProxy,
  pageNumber: number,
): Promise<EditorPageInfo> {
  const page = await pdf.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: 1 });
    return {
      pageNumber,
      width: viewport.width,
      height: viewport.height,
      rotation: viewport.rotation,
    };
  } finally {
    page.cleanup();
  }
}

export async function readEditorTextItems(
  pdf: PDFDocumentProxy,
  pageNumber: number,
): Promise<EditorTextItemInfo[]> {
  const page = await pdf.getPage(pageNumber);
  try {
    const content = await page.getTextContent();
    const items = content.items as unknown as RawTextItem[];
    return items.map((item, index) => {
      const transform = item.transform ?? [1, 0, 0, 1, 0, 0];
      const fontSize = Math.max(1, Math.abs(transform[3] ?? 0) || item.height || 12);
      return {
        index,
        text: item.str ?? '',
        x: transform[4] ?? 0,
        y: transform[5] ?? 0,
        width: Math.max(1, item.width ?? 0),
        height: fontSize,
        fontSize,
        fontName: item.fontName ?? '',
      };
    });
  } finally {
    page.cleanup();
  }
}

export async function renderEditorPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
): Promise<{ width: number; height: number; viewport: PageViewport }> {
  const page = await pdf.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale });
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new ToolError('outOfMemory');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const render = page.render({ canvas, viewport, background: '#ffffff' });
    await render.promise;
    return { width: viewport.width, height: viewport.height, viewport };
  } catch (error) {
    throw toToolError(error, 'invalidPdf');
  } finally {
    page.cleanup();
  }
}
