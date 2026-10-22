import {
  PDFArray,
  PDFContentStream,
  PDFDocument,
  PDFName,
  PDFRawStream,
  StandardFonts,
  decodePDFRawStream,
  rgb,
  type PDFPage,
  type PDFStream,
} from '@cantoo/pdf-lib';
import { ToolError, toToolError } from '@/tools/tool-error';
import { embedBengaliFont, shapeBengaliText } from './bengali';
import { drawShapedText } from './shaped-text';
import { containsBengali, hasUnsupportedPdfText } from './text-support';
import type { PdfResources } from './operations';
import {
  bytesFromLatin1,
  countTextShows,
  latin1FromBytes,
  removeTextShows,
} from './editor-content';

export type EditorItemBase = {
  id: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
};

export type EditorTextItem = EditorItemBase & {
  type: 'text';
  text: string;
  fontSize: number;
};

export type EditorImageItem = EditorItemBase & {
  type: 'image';
  bytes: ArrayBuffer;
  mime: string;
  name: string;
};

export type EditorShapeItem = EditorItemBase & {
  type: 'rect' | 'ellipse' | 'arrow' | 'highlight' | 'draw';
  borderWidth: number;
  points?: { x: number; y: number }[];
};

export type EditorItem = EditorTextItem | EditorImageItem | EditorShapeItem;

export type EditorRemoval = { page: number; index: number };

export type EditorDocumentState = {
  items: EditorItem[];
  removals: EditorRemoval[];
};

export type EditorExportResult = {
  bytes: Uint8Array;
  removedTexts: number;
  changedPages: number[];
};

/** Counts text-showing operators on every page so the UI can warn before editing. */
export async function countPageTextOperators(bytes: Uint8Array): Promise<number[]> {
  const doc = await loadDocument(bytes);
  return doc.getPages().map((page) => {
    const content = readPageContent(page);
    return content ? countTextShows(content).count : 0;
  });
}

export async function readPageTextContent(bytes: Uint8Array, pageNumber: number): Promise<string> {
  const doc = await loadDocument(bytes);
  const page = doc.getPage(pageNumber - 1);
  return readPageContent(page);
}

export async function exportEditedPdf(
  bytes: Uint8Array,
  state: EditorDocumentState,
  onProgress?: (value: number) => void,
  resources: PdfResources = {},
): Promise<EditorExportResult> {
  if (state.items.some((item) => item.type === 'text' && hasUnsupportedPdfText(item.text))) {
    throw new ToolError('unsupportedText');
  }

  const doc = await loadDocument(bytes);
  const pages = doc.getPages();
  const usesBengali = state.items.some(
    (item) => item.type === 'text' && containsBengali(item.text),
  );
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const fontBytes = resources.bengaliFontBytes ?? new Uint8Array();
  const bengaliFont = usesBengali ? await embedBengaliFont(doc, fontBytes) : undefined;

  const removalsByPage = new Map<number, Set<number>>();
  for (const removal of state.removals) {
    if (removal.page < 1 || removal.page > pages.length) throw new ToolError('invalidOrder');
    const set = removalsByPage.get(removal.page) ?? new Set<number>();
    set.add(removal.index);
    removalsByPage.set(removal.page, set);
  }

  const changedPages = new Set<number>();
  let removedTexts = 0;
  for (const [pageNumber, selected] of [...removalsByPage.entries()].sort(
    (left, right) => left[0] - right[0],
  )) {
    const page = pages[pageNumber - 1];
    if (!page) throw new ToolError('invalidOrder');
    const content = readPageContent(page);
    if (!content) throw new ToolError('unsupported', 'This page has no text layer to edit.');
    const result = removeTextShows(content, selected);
    if (result.removed !== selected.size) {
      throw new ToolError(
        'unsupported',
        'This PDF does not expose its text in a form the editor can remove safely.',
      );
    }
    const stream = doc.context.flateStream(bytesFromLatin1(result.content));
    page.node.set(PDFName.of('Contents'), doc.context.register(stream));
    changedPages.add(pageNumber);
    removedTexts += result.removed;
    onProgress?.(0.25 + (changedPages.size / Math.max(1, removalsByPage.size)) * 0.25);
  }

  for (const [itemIndex, item] of state.items.entries()) {
    const page = pages[item.page - 1];
    if (!page) throw new ToolError('invalidOrder');
    const color = parseColor(item.color);
    if (item.type === 'text') {
      if (!item.text) continue;
      const itemBengali = containsBengali(item.text);
      if (itemBengali && bengaliFont) {
        drawShapedText(page, item.text, bengaliFont, shapeBengaliText(item.text, fontBytes), {
          x: item.x,
          y: item.y,
          size: Math.max(1, item.fontSize),
          rotate: 0,
          color,
          opacity: item.opacity,
          lineHeight: 24,
        });
      } else {
        page.drawText(item.text, {
          x: item.x,
          y: item.y,
          size: Math.max(1, item.fontSize),
          font: helvetica,
          color,
          opacity: item.opacity,
        });
      }
    } else if (item.type === 'image') {
      const image = await embedImage(doc, item);
      page.drawImage(image, {
        x: item.x,
        y: item.y,
        width: Math.max(1, item.width),
        height: Math.max(1, item.height),
        opacity: item.opacity,
      });
    } else if (item.type === 'rect') {
      page.drawRectangle({
        x: item.x,
        y: item.y,
        width: Math.max(0.1, item.width),
        height: Math.max(0.1, item.height),
        borderColor: color,
        borderWidth: item.borderWidth,
        borderOpacity: item.opacity,
      });
    } else if (item.type === 'ellipse') {
      page.drawEllipse({
        x: item.x + item.width / 2,
        y: item.y + item.height / 2,
        xScale: Math.max(0.05, item.width / 2),
        yScale: Math.max(0.05, item.height / 2),
        borderColor: color,
        borderWidth: item.borderWidth,
        borderOpacity: item.opacity,
      });
    } else if (item.type === 'highlight') {
      page.drawRectangle({
        x: item.x,
        y: item.y,
        width: Math.max(0.1, item.width),
        height: Math.max(0.1, item.height),
        color,
        opacity: item.opacity,
      });
    } else if (item.type === 'arrow') {
      drawArrow(page, item, color);
    } else if (item.type === 'draw') {
      drawFreehand(page, item, color);
    }
    changedPages.add(item.page);
    onProgress?.(0.5 + ((itemIndex + 1) / Math.max(1, state.items.length)) * 0.4);
  }

  onProgress?.(0.95);
  const output = await doc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });
  onProgress?.(1);
  return {
    bytes: output,
    removedTexts,
    changedPages: [...changedPages].sort((left, right) => left - right),
  };
}

async function loadDocument(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, {
      updateMetadata: false,
    });
  } catch (error) {
    throw toToolError(error, 'invalidPdf');
  }
}

function readPageContent(page: PDFPage): string {
  const contents = page.node.Contents();
  if (!contents) return '';
  const streams: PDFStream[] = [];
  if (contents instanceof PDFArray) {
    for (let index = 0; index < contents.size(); index += 1) {
      const value = page.doc.context.lookup(contents.get(index));
      if (value && isStream(value)) streams.push(value);
    }
  } else {
    const value = page.doc.context.lookup(contents);
    if (value && isStream(value)) streams.push(value);
  }
  return streams.map(decodeStream).map(latin1FromBytes).join('\n');
}

function isStream(value: unknown): value is PDFStream {
  return value instanceof PDFRawStream || value instanceof PDFContentStream;
}

function decodeStream(stream: PDFStream): Uint8Array {
  if (stream instanceof PDFRawStream) return decodePDFRawStream(stream).decode();
  if (stream instanceof PDFContentStream) return stream.getUnencodedContents();
  return stream.getContents();
}

async function embedImage(
  doc: PDFDocument,
  item: EditorImageItem,
): Promise<Awaited<ReturnType<PDFDocument['embedPng']>>> {
  const bytes = new Uint8Array(item.bytes);
  if (item.mime === 'image/jpeg' || item.mime === 'image/jpg') return doc.embedJpg(bytes);
  if (item.mime === 'image/png') return doc.embedPng(bytes);
  throw new ToolError('invalidImage');
}

function drawArrow(page: PDFPage, item: EditorShapeItem, color: ReturnType<typeof rgb>): void {
  const start = { x: item.x, y: item.y };
  const end = { x: item.x + item.width, y: item.y + item.height };
  page.drawLine({
    start,
    end,
    thickness: item.borderWidth,
    color,
    opacity: item.opacity,
  });
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const length = Math.min(14, Math.max(6, item.borderWidth * 4));
  const left = {
    x: end.x - length * Math.cos(angle - Math.PI / 6),
    y: end.y - length * Math.sin(angle - Math.PI / 6),
  };
  const right = {
    x: end.x - length * Math.cos(angle + Math.PI / 6),
    y: end.y - length * Math.sin(angle + Math.PI / 6),
  };
  page.drawLine({
    start: end,
    end: left,
    thickness: item.borderWidth,
    color,
    opacity: item.opacity,
  });
  page.drawLine({
    start: end,
    end: right,
    thickness: item.borderWidth,
    color,
    opacity: item.opacity,
  });
}

function drawFreehand(page: PDFPage, item: EditorShapeItem, color: ReturnType<typeof rgb>): void {
  const points = item.points ?? [];
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    if (!start || !end) continue;
    page.drawLine({
      start,
      end,
      thickness: item.borderWidth,
      color,
      opacity: item.opacity,
    });
  }
}

function parseColor(value: string): ReturnType<typeof rgb> {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match?.[1]) return rgb(0.1, 0.2, 0.2);
  const hex = match[1];
  return rgb(
    Number.parseInt(hex.slice(0, 2), 16) / 255,
    Number.parseInt(hex.slice(2, 4), 16) / 255,
    Number.parseInt(hex.slice(4, 6), 16) / 255,
  );
}
