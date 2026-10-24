import { PDFDocument, rgb } from '@cantoo/pdf-lib';
import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from 'pdfjs-dist';
import { ToolError, toToolError } from '@/tools/tool-error';
import { joinPageTexts, collectPageText } from '@/tools/pdf/text';
import { dpiToScale, outputBaseName, safeCanvasSize } from '@/tools/pdf/render-math';

GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

/**
 * PDF.js loads maps, fallback fonts and image decoders at runtime. They are
 * copied from `pdfjs-dist` into `public/pdfjs` so no request leaves the site.
 * Set NEXT_PUBLIC_BASE_PATH when the app is hosted under a sub-path.
 */
const pdfAssetBase = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/pdfjs/`;

export type PdfTextResult = { text: string; pageCount: number; pages: number[] };

export type RenderedPage = {
  pageNumber: number;
  name: string;
  blob: Blob;
  width: number;
  height: number;
};

export type PdfRenderFormat = 'jpeg' | 'png';

const MAX_IMAGE_OUTPUTS = 100;

function abortError(): DOMException {
  return new DOMException('The job was cancelled.', 'AbortError');
}

export type OpenPdf = { pdf: PDFDocumentProxy; destroy: () => Promise<void> };

export async function openPdfDocument(file: File): Promise<OpenPdf> {
  return openPdfBytes(new Uint8Array(await file.arrayBuffer()));
}

export async function openPdfBytes(bytes: Uint8Array): Promise<OpenPdf> {
  let loadingTask: ReturnType<typeof getDocument> | null = null;
  try {
    const data = bytes.slice();
    loadingTask = getDocument({
      data,
      useSystemFonts: true,
      cMapUrl: `${pdfAssetBase}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${pdfAssetBase}standard_fonts/`,
      wasmUrl: `${pdfAssetBase}wasm/`,
      iccUrl: `${pdfAssetBase}iccs/`,
    });
    const pdf = await loadingTask.promise;
    return { pdf, destroy: () => loadingTask?.destroy() ?? Promise.resolve() };
  } catch (error) {
    await loadingTask?.destroy().catch(() => undefined);
    throw toToolError(error, 'invalidPdf');
  }
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new ToolError('failed'));
      },
      type,
      quality,
    );
  });
}

function hexToPdfColor(hex: string): ReturnType<typeof rgb> {
  const value = hex.replace('#', '').trim();
  let r = 1;
  let g = 1;
  let b = 1;
  if (value.length === 3) {
    r = parseInt(value.charAt(0) + value.charAt(0), 16) / 255;
    g = parseInt(value.charAt(1) + value.charAt(1), 16) / 255;
    b = parseInt(value.charAt(2) + value.charAt(2), 16) / 255;
  } else if (value.length >= 6) {
    r = parseInt(value.slice(0, 2), 16) / 255;
    g = parseInt(value.slice(2, 4), 16) / 255;
    b = parseInt(value.slice(4, 6), 16) / 255;
  }
  return rgb(r, g, b);
}

async function renderPage(
  page: PDFPageProxy,
  scale: number,
  format: PdfRenderFormat,
  quality: number,
  signal: AbortSignal,
  appearance: { grayscale?: boolean } = {},
): Promise<{ blob: Blob; width: number; height: number }> {
  if (signal.aborted) throw abortError();

  const base = page.getViewport({ scale: 1 });
  const safe = safeCanvasSize(base.width, base.height, scale);
  const viewport = page.getViewport({ scale: safe.scale });
  const canvas = document.createElement('canvas');
  canvas.width = safe.width;
  canvas.height = safe.height;
  const context = canvas.getContext('2d', { alpha: format === 'png' });
  if (!context) throw new ToolError('outOfMemory');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.filter = appearance.grayscale ? 'grayscale(1)' : 'none';

  const renderTask = page.render({
    canvas,
    viewport,
    background: '#ffffff',
  });
  const onAbort = () => renderTask.cancel();
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    await renderTask.promise;
    if (signal.aborted) throw abortError();
    const blob = await canvasBlob(
      canvas,
      format === 'jpeg' ? 'image/jpeg' : 'image/png',
      format === 'jpeg' ? quality : undefined,
    );
    return { blob, width: canvas.width, height: canvas.height };
  } catch (error) {
    if (signal.aborted) throw abortError();
    throw toToolError(error, 'failed');
  } finally {
    signal.removeEventListener('abort', onAbort);
    page.cleanup();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function extractPdfText(
  file: File,
  pages: number[],
  onProgress: (value: number) => void,
  signal: AbortSignal,
): Promise<PdfTextResult> {
  const { pdf, destroy } = await openPdfDocument(file);
  try {
    if (pages.length === 0) throw new ToolError('invalidRange');
    const texts: string[] = [];
    for (const [index, pageNumber] of pages.entries()) {
      if (signal.aborted) throw abortError();
      if (pageNumber < 1 || pageNumber > pdf.numPages) throw new ToolError('invalidRange');
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      texts.push(
        collectPageText(content.items as unknown as Parameters<typeof collectPageText>[0]),
      );
      page.cleanup();
      onProgress((index + 1) / pages.length);
    }
    return {
      text: joinPageTexts(texts),
      pageCount: pdf.numPages,
      pages,
    };
  } finally {
    await destroy();
  }
}

export async function renderPdfPages(
  file: File,
  options: {
    pages: number[];
    format: PdfRenderFormat;
    dpi: number;
    quality: number;
  },
  onProgress: (value: number) => void,
  signal: AbortSignal,
): Promise<RenderedPage[]> {
  if (options.pages.length === 0) throw new ToolError('invalidRange');
  if (options.pages.length > MAX_IMAGE_OUTPUTS) throw new ToolError('tooManyOutputs');

  const { pdf, destroy } = await openPdfDocument(file);
  const scale = dpiToScale(options.dpi);
  const baseName = outputBaseName(file.name);
  const extension = options.format === 'jpeg' ? 'jpg' : 'png';

  try {
    const outputs: RenderedPage[] = [];
    for (const [index, pageNumber] of options.pages.entries()) {
      if (signal.aborted) throw abortError();
      if (pageNumber < 1 || pageNumber > pdf.numPages) throw new ToolError('invalidRange');
      const page = await pdf.getPage(pageNumber);
      const rendered = await renderPage(page, scale, options.format, options.quality, signal);
      outputs.push({
        pageNumber,
        name: `${baseName}-page-${pageNumber}.${extension}`,
        ...rendered,
      });
      onProgress((index + 1) / options.pages.length);
    }
    return outputs;
  } finally {
    await destroy();
  }
}

/** Draws the first page into a preview canvas. */
export async function drawPdfPreview(
  file: File,
  canvas: HTMLCanvasElement,
  maxWidth: number,
  maxHeight: number,
  signal: AbortSignal,
): Promise<void> {
  const { pdf, destroy } = await openPdfDocument(file);
  let page: PDFPageProxy | null = null;
  try {
    page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(maxWidth / base.width, maxHeight / base.height);
    const safe = safeCanvasSize(base.width, base.height, scale);
    const viewport = page.getViewport({ scale: safe.scale });
    canvas.width = safe.width;
    canvas.height = safe.height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new ToolError('outOfMemory');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const task = page.render({ canvas, viewport, background: '#ffffff' });
    const onAbort = () => task.cancel();
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      await task.promise;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  } finally {
    page?.cleanup();
    await destroy();
  }
}

/** Draws a specific page into a thumbnail canvas. */
export async function drawPageThumbnail(
  file: File,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  maxWidth: number,
  maxHeight: number,
  signal: AbortSignal,
): Promise<void> {
  const { pdf, destroy } = await openPdfDocument(file);
  let page: PDFPageProxy | null = null;
  try {
    if (pageNumber < 1 || pageNumber > pdf.numPages) throw new ToolError('invalidRange');
    page = await pdf.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(maxWidth / base.width, maxHeight / base.height);
    const safe = safeCanvasSize(base.width, base.height, scale);
    const viewport = page.getViewport({ scale: safe.scale });
    canvas.width = safe.width;
    canvas.height = safe.height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new ToolError('outOfMemory');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const task = page.render({ canvas, viewport, background: '#ffffff' });
    const onAbort = () => task.cancel();
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      await task.promise;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  } finally {
    page?.cleanup();
    await destroy();
  }
}

export async function rasterizePdf(
  file: File,
  options: { pages: number[]; dpi: number; quality: number; grayscale?: boolean },
  onProgress: (value: number) => void,
  signal: AbortSignal,
): Promise<{ blob: Blob; pageCount: number }> {
  const { pdf, destroy } = await openPdfDocument(file);
  const output = await PDFDocument.create();
  const scale = dpiToScale(options.dpi);

  try {
    for (const [index, pageNumber] of options.pages.entries()) {
      if (signal.aborted) throw abortError();
      if (pageNumber < 1 || pageNumber > pdf.numPages) throw new ToolError('invalidRange');
      const page = await pdf.getPage(pageNumber);
      const size = page.getViewport({ scale: 1 });
      const rendered = await renderPage(page, scale, 'jpeg', options.quality, signal, {
        grayscale: options.grayscale === true,
      });
      const image = await output.embedJpg(new Uint8Array(await rendered.blob.arrayBuffer()));
      const outputPage = output.addPage([size.width, size.height]);
      outputPage.drawImage(image, {
        x: 0,
        y: 0,
        width: size.width,
        height: size.height,
      });
      onProgress((index + 1) / options.pages.length);
    }

    const bytes = await output.save({
      useObjectStreams: true,
      addDefaultPage: false,
      updateFieldAppearances: false,
    });
    return { blob: new Blob([bytes], { type: 'application/pdf' }), pageCount: pdf.numPages };
  } finally {
    await destroy();
  }
}

/** Sheet sizes in PDF points. */
export type SheetSize =
  | 'a3'
  | 'a4'
  | 'a5'
  | 'letter'
  | 'legal'
  | 'custom';

const SHEET_DIMENSIONS_IN_POINTS: Record<SheetSize, { width: number; height: number }> = {
  a3: { width: 841.89, height: 1190.55 },
  a4: { width: 595.28, height: 841.89 },
  a5: { width: 419.53, height: 595.28 },
  letter: { width: 612, height: 792 },
  legal: { width: 612, height: 1008 },
  custom: { width: 595.28, height: 841.89 },
};

/** How the source page maps onto the target sheet. */
export type FitMode = 'fit' | 'fill' | 'stretch';

/**
 * Re-renders each page and places it on a sheet of the requested size,
 * scaled to fit inside the margins. Used by the page-size tool.
 */
export async function reflowPdf(
  file: File,
  options: {
    pages: number[];
    sheetSize: SheetSize;
    customWidth: number;
    customHeight: number;
    customUnit: 'mm' | 'in';
    orientation: 'portrait' | 'landscape';
    fit: FitMode;
    margin: number;
    dpi: number;
    quality: number;
    backgroundColor: string;
  },
  onProgress: (value: number) => void,
  signal: AbortSignal,
): Promise<{ blob: Blob; pageCount: number }> {
  const { pdf, destroy } = await openPdfDocument(file);
  const output = await PDFDocument.create();
  const scale = dpiToScale(options.dpi);
  let base: { width: number; height: number };
  if (options.sheetSize === 'custom') {
    const factor = options.customUnit === 'in' ? 72 : 72 / 25.4;
    base = {
      width: options.customWidth * factor,
      height: options.customHeight * factor,
    };
  } else {
    base = SHEET_DIMENSIONS_IN_POINTS[options.sheetSize] ?? SHEET_DIMENSIONS_IN_POINTS.a4;
  }
  const sheet =
    options.orientation === 'landscape'
      ? { width: Math.max(base.width, base.height), height: Math.min(base.width, base.height) }
      : { width: Math.min(base.width, base.height), height: Math.max(base.width, base.height) };
  const margin = Math.min(Math.max(0, options.margin), 120);

  try {
    for (const [index, pageNumber] of options.pages.entries()) {
      if (signal.aborted) throw abortError();
      if (pageNumber < 1 || pageNumber > pdf.numPages) throw new ToolError('invalidRange');
      const page = await pdf.getPage(pageNumber);
      const rendered = await renderPage(page, scale, 'jpeg', options.quality, signal);
      const image = await output.embedJpg(new Uint8Array(await rendered.blob.arrayBuffer()));
      const outputPage = output.addPage([sheet.width, sheet.height]);
      const innerWidth = Math.max(1, sheet.width - margin * 2);
      const innerHeight = Math.max(1, sheet.height - margin * 2);

      let drawWidth: number;
      let drawHeight: number;
      if (options.fit === 'stretch') {
        drawWidth = innerWidth;
        drawHeight = innerHeight;
      } else if (options.fit === 'fill') {
        const fill = Math.max(innerWidth / rendered.width, innerHeight / rendered.height);
        drawWidth = rendered.width * fill;
        drawHeight = rendered.height * fill;
      } else {
        const fit = Math.min(innerWidth / rendered.width, innerHeight / rendered.height);
        drawWidth = rendered.width * fit;
        drawHeight = rendered.height * fit;
      }

      // Fill background if not white
      if (options.backgroundColor && options.backgroundColor !== '#ffffff') {
        outputPage.drawRectangle({
          x: 0,
          y: 0,
          width: sheet.width,
          height: sheet.height,
          color: hexToPdfColor(options.backgroundColor),
        });
      }

      outputPage.drawImage(image, {
        x: margin + (innerWidth - drawWidth) / 2,
        y: margin + (innerHeight - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight,
      });
      onProgress((index + 1) / options.pages.length);
    }

    const bytes = await output.save({
      useObjectStreams: true,
      addDefaultPage: false,
      updateFieldAppearances: false,
    });
    return { blob: new Blob([bytes], { type: 'application/pdf' }), pageCount: pdf.numPages };
  } finally {
    await destroy();
  }
}
