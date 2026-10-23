import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { safeBaseName } from '@/lib/download';
import { ToolError, toToolError } from '@/tools/tool-error';
import { embedBengaliFont, shapeBengaliText } from './bengali';
import { drawShapedText } from './shaped-text';
import { containsBengali, hasUnsupportedPdfText } from './text-support';
import { fitWatermark } from './watermark-layout';
import {
  allPages,
  formatPageRanges,
  parsePageOrder,
  parsePageSelection,
  parseRangeGroups,
} from './page-ranges';
import {
  cropPages,
  fillForm,
  nUp,
  repairPdf,
  renderDocBlocks,
  type DocRenderOptions,
} from './tier2';
import type { DocBlock } from './document-blocks';

export type PdfInput = { name: string; bytes: Uint8Array };
export type PdfOutput = { name: string; bytes: Uint8Array; mime: string };
export type Progress = (value: number) => void;
export type PdfResources = { bengaliFontBytes?: Uint8Array };

export type PdfMetadata = {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
};

export type PdfInfo = {
  pageCount: number;
  encrypted: boolean;
  metadata: PdfMetadata;
};

export type PdfOperation =
  | { kind: 'merge' }
  | { kind: 'split'; mode: 'ranges' | 'each'; ranges: string }
  | { kind: 'remove-pages'; pages: string }
  | { kind: 'extract-pages'; pages: string }
  | { kind: 'organise'; order: number[] }
  | { kind: 'rotate'; angle: 90 | 180 | 270; pages: string }
  | {
      kind: 'page-numbers';
      pages: string;
      position: TextPosition;
      start: number;
      format: 'number' | 'number-of-total';
      fontSize: number;
      margin: number;
    }
  | {
      kind: 'watermark';
      text: string;
      pages: string;
      opacity: number;
      fontSize: number;
      angle: number;
      color: string;
    }
  | {
      kind: 'protect';
      userPassword: string;
      ownerPassword: string;
      allowPrinting: boolean;
      allowCopying: boolean;
      allowModifying: boolean;
    }
  | { kind: 'unlock'; password: string }
  | { kind: 'metadata'; metadata: PdfMetadata }
  | { kind: 'jpg-to-pdf'; pageSize: 'fit' | 'a4'; margin: number }
  | { kind: 'compress-safe' }
  | { kind: 'crop'; top: number; right: number; bottom: number; left: number; pages: string }
  | { kind: 'n-up'; per: 2 | 4 | 6; margin: number; gap: number }
  | { kind: 'forms-fill'; values: Record<string, string>; flatten: boolean }
  | { kind: 'repair' }
  | { kind: 'doc-to-pdf'; blocks: DocBlock[]; options: DocRenderOptions };

export type TextPosition =
  'bottom-left' | 'bottom-center' | 'bottom-right' | 'top-left' | 'top-center' | 'top-right';

const MAX_SPLIT_FILES = 100;
const PDF_MIME = 'application/pdf';

function baseName(name: string, fallback = 'document'): string {
  return safeBaseName(name, fallback);
}

function pdfName(input: PdfInput, suffix: string): string {
  return `${baseName(input.name)}${suffix}.pdf`;
}

async function loadPdf(bytes: Uint8Array, password?: string): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, {
      updateMetadata: false,
      ...(password === undefined ? {} : { password }),
    });
  } catch (error) {
    throw toToolError(error, 'invalidPdf');
  }
}

async function savePdf(doc: PDFDocument): Promise<Uint8Array> {
  return doc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });
}

function readMetadata(doc: PDFDocument): PdfMetadata {
  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
  };
}

/** Reads page count and metadata without decrypting content. */
export async function inspectPdf(bytes: Uint8Array): Promise<PdfInfo> {
  try {
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const encrypted = doc.isEncrypted;
    let pageCount = 0;
    try {
      pageCount = doc.getPageCount();
    } catch {
      pageCount = 0;
    }

    return {
      pageCount,
      encrypted,
      metadata: encrypted
        ? { title: '', author: '', subject: '', keywords: '', creator: '', producer: '' }
        : readMetadata(doc),
    };
  } catch (error) {
    throw toToolError(error, 'invalidPdf');
  }
}

function parseColor(value: string): ReturnType<typeof rgb> {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match?.[1]) return rgb(0.35, 0.4, 0.43);
  const hex = match[1];
  return rgb(
    Number.parseInt(hex.slice(0, 2), 16) / 255,
    Number.parseInt(hex.slice(2, 4), 16) / 255,
    Number.parseInt(hex.slice(4, 6), 16) / 255,
  );
}

function drawPositionedText(
  page: PDFPage,
  text: string,
  font: PDFFont,
  options: {
    position: TextPosition;
    size: number;
    margin: number;
    color: ReturnType<typeof rgb>;
  },
): void {
  const { width, height } = page.getSize();
  const textWidth = font.widthOfTextAtSize(text, options.size);
  const left = options.margin;
  const right = width - options.margin - textWidth;
  const top = height - options.margin - options.size;
  const bottom = options.margin;

  const x = options.position.endsWith('left')
    ? left
    : options.position.endsWith('right')
      ? right
      : (width - textWidth) / 2;
  const y = options.position.startsWith('top') ? top : bottom;

  page.drawText(text, {
    x: Math.max(options.margin, Math.min(x, width - options.margin - textWidth)),
    y,
    size: options.size,
    font,
    color: options.color,
  });
}

function pageLabel(pages: readonly number[]): string {
  return (
    formatPageRanges(pages)
      .replace(/[^\d]+/g, '-')
      .replace(/^-|-$/g, '') || 'pages'
  );
}

async function merge(files: PdfInput[], progress: Progress): Promise<PdfOutput[]> {
  if (files.length === 0) throw new ToolError('empty');
  const output = await PDFDocument.create();

  for (const [index, input] of files.entries()) {
    const source = await loadPdf(input.bytes);
    const pages = await output.copyPages(source, source.getPageIndices());
    for (const page of pages) output.addPage(page);
    progress((index + 1) / files.length);
  }

  return [
    {
      name: pdfName(files[0]!, '-merged'),
      bytes: await savePdf(output),
      mime: PDF_MIME,
    },
  ];
}

async function split(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'split' }>,
  progress: Progress,
): Promise<PdfOutput[]> {
  const source = await loadPdf(input.bytes);
  const pageCount = source.getPageCount();
  const groups =
    options.mode === 'each'
      ? allPages(pageCount).map((page) => [page])
      : parseRangeGroups(options.ranges, pageCount);

  if (groups.length > MAX_SPLIT_FILES) throw new ToolError('tooManyOutputs');

  const outputs: PdfOutput[] = [];
  for (const [index, group] of groups.entries()) {
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(
      source,
      group.map((page) => page - 1),
    );
    for (const page of pages) doc.addPage(page);
    outputs.push({
      name: `${baseName(input.name)}-pages-${pageLabel(group)}.pdf`,
      bytes: await savePdf(doc),
      mime: PDF_MIME,
    });
    progress((index + 1) / groups.length);
  }

  return outputs;
}

async function extractPages(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'extract-pages' }>,
): Promise<PdfOutput[]> {
  const source = await loadPdf(input.bytes);
  const pages = parsePageSelection(options.pages, source.getPageCount());
  const doc = await PDFDocument.create();
  const copied = await doc.copyPages(
    source,
    pages.map((page) => page - 1),
  );
  for (const page of copied) doc.addPage(page);

  return [
    {
      name: pdfName(input, '-extracted'),
      bytes: await savePdf(doc),
      mime: PDF_MIME,
    },
  ];
}

async function removePages(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'remove-pages' }>,
): Promise<PdfOutput[]> {
  const source = await loadPdf(input.bytes);
  const pageCount = source.getPageCount();
  const remove = new Set(parsePageSelection(options.pages, pageCount));
  const keep = allPages(pageCount).filter((page) => !remove.has(page));
  if (keep.length === 0) throw new ToolError('noPages');

  const doc = await PDFDocument.create();
  const copied = await doc.copyPages(
    source,
    keep.map((page) => page - 1),
  );
  for (const page of copied) doc.addPage(page);

  return [
    {
      name: pdfName(input, '-pages-removed'),
      bytes: await savePdf(doc),
      mime: PDF_MIME,
    },
  ];
}

async function organise(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'organise' }>,
): Promise<PdfOutput[]> {
  const source = await loadPdf(input.bytes);
  const order = parsePageOrder(options.order.join(','), source.getPageCount());
  const doc = await PDFDocument.create();
  const copied = await doc.copyPages(
    source,
    order.map((page) => page - 1),
  );
  for (const page of copied) doc.addPage(page);

  return [
    {
      name: pdfName(input, '-organised'),
      bytes: await savePdf(doc),
      mime: PDF_MIME,
    },
  ];
}

async function rotate(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'rotate' }>,
  progress: Progress,
): Promise<PdfOutput[]> {
  const doc = await loadPdf(input.bytes);
  const pages = new Set(parsePageSelection(options.pages, doc.getPageCount()));

  for (const [index, page] of doc.getPages().entries()) {
    if (pages.has(index + 1)) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + options.angle) % 360));
    }
    progress((index + 1) / doc.getPageCount());
  }

  return [{ name: pdfName(input, '-rotated'), bytes: await savePdf(doc), mime: PDF_MIME }];
}

async function addPageNumbers(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'page-numbers' }>,
  progress: Progress,
): Promise<PdfOutput[]> {
  const doc = await loadPdf(input.bytes);
  const pageCount = doc.getPageCount();
  const selected = new Set(parsePageSelection(options.pages, pageCount));
  const font = await doc.embedFont(StandardFonts.Helvetica);

  try {
    for (const [index, page] of doc.getPages().entries()) {
      const pageNumber = index + 1;
      if (selected.has(pageNumber)) {
        const label =
          options.format === 'number-of-total'
            ? `${options.start + pageNumber - 1} / ${pageCount}`
            : `${options.start + pageNumber - 1}`;
        drawPositionedText(page, label, font, {
          position: options.position,
          size: options.fontSize,
          margin: options.margin,
          color: rgb(0.32, 0.37, 0.4),
        });
      }
      progress((index + 1) / pageCount);
    }
  } catch (error) {
    throw toToolError(error, 'unsupportedText');
  }

  return [
    {
      name: pdfName(input, '-numbered'),
      bytes: await savePdf(doc),
      mime: PDF_MIME,
    },
  ];
}

async function watermark(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'watermark' }>,
  progress: Progress,
  resources: PdfResources,
): Promise<PdfOutput[]> {
  const text = options.text.trim();
  if (!text) throw new ToolError('empty');
  if (hasUnsupportedPdfText(text)) throw new ToolError('unsupportedText');

  const doc = await loadPdf(input.bytes);
  const pageCount = doc.getPageCount();
  const selected = new Set(parsePageSelection(options.pages, pageCount));
  const bengali = containsBengali(text);
  const fontBytes = resources.bengaliFontBytes ?? new Uint8Array();
  const font = bengali
    ? await embedBengaliFont(doc, fontBytes)
    : await doc.embedFont(StandardFonts.HelveticaBold);
  const shaped = bengali ? shapeBengaliText(text, fontBytes) : null;

  try {
    if (!bengali && font.encodeText(text).decodeText() !== text) {
      throw new ToolError('unsupportedText');
    }
    for (const [index, page] of doc.getPages().entries()) {
      if (selected.has(index + 1)) {
        const { width, height } = page.getSize();
        const placement = fitWatermark(
          font.widthOfTextAtSize(text, options.fontSize),
          font.heightAtSize(options.fontSize, { descender: true }),
          width,
          height,
          options.angle,
          options.fontSize,
        );
        const color = parseColor(options.color);
        if (bengali && shaped) {
          drawShapedText(page, text, font, shaped, {
            x: placement.x,
            y: placement.y,
            size: placement.fontSize,
            rotate: options.angle,
            color,
            opacity: options.opacity,
          });
        } else {
          page.drawText(text, {
            x: placement.x,
            y: placement.y,
            size: placement.fontSize,
            font,
            color,
            opacity: options.opacity,
            rotate: degrees(options.angle),
          });
        }
      }
      progress((index + 1) / pageCount);
    }
  } catch (error) {
    throw toToolError(error, 'unsupportedText');
  }

  return [
    {
      name: pdfName(input, '-watermarked'),
      bytes: await savePdf(doc),
      mime: PDF_MIME,
    },
  ];
}

async function protect(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'protect' }>,
): Promise<PdfOutput[]> {
  if (!options.userPassword) throw new ToolError('passwordRequired');

  const doc = await loadPdf(input.bytes);
  try {
    doc.encrypt({
      userPassword: options.userPassword,
      ownerPassword: options.ownerPassword || options.userPassword,
      algorithm: 'AES-256',
      permissions: {
        printing: options.allowPrinting ? 'highResolution' : false,
        copying: options.allowCopying,
        modifying: options.allowModifying,
        annotating: options.allowModifying,
        fillingForms: options.allowModifying,
        documentAssembly: options.allowModifying,
      },
    });
  } catch (error) {
    throw toToolError(error, 'unsupported');
  }

  return [
    {
      name: pdfName(input, '-protected'),
      bytes: await doc.save({ useObjectStreams: false }),
      mime: PDF_MIME,
    },
  ];
}

async function unlock(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'unlock' }>,
): Promise<PdfOutput[]> {
  const doc = await loadPdf(input.bytes, options.password);
  return [{ name: pdfName(input, '-unlocked'), bytes: await savePdf(doc), mime: PDF_MIME }];
}

async function editMetadata(
  input: PdfInput,
  options: Extract<PdfOperation, { kind: 'metadata' }>,
): Promise<PdfOutput[]> {
  const doc = await loadPdf(input.bytes);
  const metadata = options.metadata;

  doc.setTitle(metadata.title);
  doc.setAuthor(metadata.author);
  doc.setSubject(metadata.subject);
  doc.setCreator(metadata.creator);
  doc.setProducer(metadata.producer);
  doc.setKeywords(
    metadata.keywords
      .split(',')
      .map((keyword) => keyword.trim())
      .filter(Boolean),
  );

  return [
    {
      name: pdfName(input, '-metadata'),
      bytes: await savePdf(doc),
      mime: PDF_MIME,
    },
  ];
}

async function imagesToPdf(
  files: PdfInput[],
  options: Extract<PdfOperation, { kind: 'jpg-to-pdf' }>,
  progress: Progress,
): Promise<PdfOutput[]> {
  if (files.length === 0) throw new ToolError('empty');
  const doc = await PDFDocument.create();

  for (const [index, input] of files.entries()) {
    const isPng =
      input.name.toLowerCase().endsWith('.png') ||
      bytesStartWith(input.bytes, [0x89, 0x50, 0x4e, 0x47]);
    const image = isPng ? await doc.embedPng(input.bytes) : await doc.embedJpg(input.bytes);
    const margin = Math.max(0, options.margin);

    if (options.pageSize === 'fit') {
      const page = doc.addPage([image.width + margin * 2, image.height + margin * 2]);
      page.drawImage(image, {
        x: margin,
        y: margin,
        width: image.width,
        height: image.height,
      });
    } else {
      const pageWidth = 595.28;
      const pageHeight = 841.89;
      const page = doc.addPage([pageWidth, pageHeight]);
      const scale = Math.min(
        (pageWidth - margin * 2) / image.width,
        (pageHeight - margin * 2) / image.height,
      );
      const width = image.width * scale;
      const height = image.height * scale;
      page.drawImage(image, {
        x: (pageWidth - width) / 2,
        y: (pageHeight - height) / 2,
        width,
        height,
      });
    }

    progress((index + 1) / files.length);
  }

  return [
    {
      name: `${baseName(files[0]!.name, 'images')}-images.pdf`,
      bytes: await savePdf(doc),
      mime: PDF_MIME,
    },
  ];
}

function bytesStartWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

async function compressSafe(input: PdfInput): Promise<PdfOutput[]> {
  const doc = await loadPdf(input.bytes);
  return [
    {
      name: pdfName(input, '-compressed'),
      bytes: await doc.save({
        useObjectStreams: true,
        addDefaultPage: false,
        updateFieldAppearances: false,
      }),
      mime: PDF_MIME,
    },
  ];
}

export async function runPdfOperation(
  operation: PdfOperation,
  files: PdfInput[],
  progress: Progress = () => {},
  resources: PdfResources = {},
): Promise<PdfOutput[]> {
  if (files.length === 0) throw new ToolError('empty');
  const first = files[0]!;

  switch (operation.kind) {
    case 'merge':
      return merge(files, progress);
    case 'split':
      return split(first, operation, progress);
    case 'remove-pages':
      return removePages(first, operation);
    case 'extract-pages':
      return extractPages(first, operation);
    case 'organise':
      return organise(first, operation);
    case 'rotate':
      return rotate(first, operation, progress);
    case 'page-numbers':
      return addPageNumbers(first, operation, progress);
    case 'watermark':
      return watermark(first, operation, progress, resources);
    case 'protect':
      return protect(first, operation);
    case 'unlock':
      return unlock(first, operation);
    case 'metadata':
      return editMetadata(first, operation);
    case 'jpg-to-pdf':
      return imagesToPdf(files, operation, progress);
    case 'compress-safe':
      return compressSafe(first);
    case 'crop':
      return cropPages(first, operation);
    case 'n-up':
      return nUp(first, operation, progress);
    case 'forms-fill':
      return fillForm(first, operation);
    case 'repair':
      return repairPdf(first);
    case 'doc-to-pdf':
      return [
        {
          name: `${baseName(first.name, 'text')}-converted.pdf`,
          bytes: await renderDocBlocks(operation.blocks, operation.options, resources, progress),
          mime: PDF_MIME,
        },
      ];
  }
}
