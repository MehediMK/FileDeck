import { PDFDocument } from '@cantoo/pdf-lib';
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

async function renderPage(
  page: PDFPageProxy,
  scale: number,
  format: PdfRenderFormat,
  quality: number,
  signal: AbortSignal,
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

export async function rasterizePdf(
  file: File,
  options: { pages: number[]; dpi: number; quality: number },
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
      const rendered = await renderPage(page, scale, 'jpeg', options.quality, signal);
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
