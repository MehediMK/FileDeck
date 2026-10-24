/** Phase 7 PDF operations: crop, N-up, forms, repair and document rendering. */

import {
  PDFDocument,
  PDFCheckBox,
  PDFDropdown,
  PDFTextField,
  PDFRadioGroup,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { safeBaseName } from '@/lib/download';
import { ToolError, toToolError } from '@/tools/tool-error';
import { DOC_MAX_PAGES, type DocBlock } from './document-blocks';
import { allPages, parsePageSelection } from './page-ranges';
import { containsBengali, hasUnsupportedPdfText } from './text-support';
import { embedBengaliFont, shapeBengaliText } from './bengali';
import { drawShapedText } from './shaped-text';
import type { PdfInput, PdfOutput, Progress, PdfResources } from './operations';

const PDF_MIME = 'application/pdf';

function baseName(name: string, fallback = 'document'): string {
  return safeBaseName(name, fallback);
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

function output(name: string, bytes: Uint8Array): PdfOutput {
  return { name, bytes, mime: PDF_MIME };
}

// ---------------------------------------------------------------------------
// Crop
// ---------------------------------------------------------------------------

export type CropRequest = {
  kind: 'crop';
  top: number;
  right: number;
  bottom: number;
  left: number;
  pages: string;
};

export async function cropPages(first: PdfInput, request: CropRequest): Promise<PdfOutput[]> {
  const doc = await loadPdf(first.bytes);
  const pages = request.pages.trim()
    ? parsePageSelection(request.pages, doc.getPageCount())
    : allPages(doc.getPageCount());
  const top = clampMargin(request.top);
  const bottom = clampMargin(request.bottom);
  const left = clampMargin(request.left);
  const right = clampMargin(request.right);

  for (const pageNumber of pages) {
    const page = doc.getPage(pageNumber - 1);
    if (!page) throw new ToolError('invalidRange');
    const { width, height } = page.getSize();
    const keepWidth = width - left - right;
    const keepHeight = height - top - bottom;
    if (keepWidth < 36 || keepHeight < 36) throw new ToolError('invalidRange');
    page.setCropBox(left, bottom, keepWidth, keepHeight);
  }
  return [output(`${baseName(first.name)}-cropped.pdf`, await doc.save())];
}

function clampMargin(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(400, Math.max(0, value));
}

// ---------------------------------------------------------------------------
// N-up
// ---------------------------------------------------------------------------

export type NUpRequest = {
  kind: 'n-up';
  per: 2 | 4 | 6;
  margin: number;
  gap: number;
};

const NUP_PAGE_COUNTS: Record<number, { columns: number; rows: number; landscape: boolean }> = {
  2: { columns: 2, rows: 1, landscape: true },
  4: { columns: 2, rows: 2, landscape: false },
  6: { columns: 2, rows: 3, landscape: false },
};

const NUP_SHEET = { portrait: { width: 595.28, height: 841.89 } };

export async function nUp(
  first: PdfInput,
  request: NUpRequest,
  progress: Progress,
): Promise<PdfOutput[]> {
  const source = await loadPdf(first.bytes);
  const pageCount = source.getPageCount();
  if (pageCount === 0) throw new ToolError('invalidPdf');
  const layout = NUP_PAGE_COUNTS[request.per];
  if (!layout) throw new ToolError('invalidInput');

  const out = await PDFDocument.create();
  const embedded = await out.embedPdf(source, source.getPageIndices());
  const width = layout.landscape ? NUP_SHEET.portrait.height : NUP_SHEET.portrait.width;
  const height = layout.landscape ? NUP_SHEET.portrait.width : NUP_SHEET.portrait.height;
  const margin = clampMargin(request.margin);
  const gap = clampMargin(request.gap);

  const perSheet = request.per;
  for (let start = 0; start < pageCount; start += perSheet) {
    const sheet = out.addPage([width, height]);
    const cellWidth = (width - margin * 2 - gap * (layout.columns - 1)) / layout.columns;
    const cellHeight = (height - margin * 2 - gap * (layout.rows - 1)) / layout.rows;
    for (let offset = 0; offset < perSheet; offset += 1) {
      const index = start + offset;
      if (index >= pageCount) break;
      const embeddedPage = embedded[index];
      if (!embeddedPage) continue;
      const column = offset % layout.columns;
      const row = Math.floor(offset / layout.columns);
      const fit = Math.min(cellWidth / embeddedPage.width, cellHeight / embeddedPage.height);
      const drawWidth = embeddedPage.width * fit;
      const drawHeight = embeddedPage.height * fit;
      const x = margin + column * (cellWidth + gap) + (cellWidth - drawWidth) / 2;
      const y =
        height - margin - (row + 1) * cellHeight - row * gap + (cellHeight - drawHeight) / 2;
      sheet.drawPage(embeddedPage, { x, y, width: drawWidth, height: drawHeight });
    }
    progress(Math.min(0.95, (start + perSheet) / pageCount));
  }
  return [output(`${baseName(first.name)}-${request.per}-up.pdf`, await out.save())];
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

export type FormFieldType = 'text' | 'checkbox' | 'dropdown' | 'radio' | 'unknown';

export type FormFieldRect = {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type FormFieldInfo = {
  name: string;
  type: FormFieldType;
  value: string;
  options: string[];
  rects: FormFieldRect[];
};

export async function readFormFields(bytes: Uint8Array): Promise<FormFieldInfo[]> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  } catch {
    throw new ToolError('invalidPdf');
  }
  const form = doc.getForm();
  const pageByRef = new Map(
    doc.getPages().map((page, index) => [page.ref.toString(), index + 1] as const),
  );
  const fields: FormFieldInfo[] = [];
  for (const field of form.getFields()) {
    const name = field.getName();
    let type: FormFieldType = 'unknown';
    let value = '';
    let options: string[] = [];
    if (field instanceof PDFTextField) {
      type = 'text';
      value = field.getText() ?? '';
    } else if (field instanceof PDFCheckBox) {
      type = 'checkbox';
      value = field.isChecked() ? 'true' : 'false';
    } else if (field instanceof PDFDropdown) {
      type = 'dropdown';
      value = field.getSelected()[0] ?? '';
      options = field.getOptions();
    } else if (field instanceof PDFRadioGroup) {
      type = 'radio';
      value = field.getSelected() ?? '';
      options = field.getOptions();
    }

    const rects: FormFieldRect[] = [];
    try {
      for (const widget of field.acroField.getWidgets()) {
        const pageRef = widget.P();
        const page = pageRef ? pageByRef.get(pageRef.toString()) : undefined;
        if (!page) continue;
        const box = widget.getRectangle();
        if (box.width <= 0 || box.height <= 0) continue;
        rects.push({ page, ...box });
      }
    } catch {
      // A malformed widget should not prevent the remaining fields from loading.
    }

    fields.push({ name, type, value, options, rects });
  }
  return fields;
}

export type FormsFillRequest = {
  kind: 'forms-fill';
  values: Record<string, string>;
  flatten: boolean;
};

export async function fillForm(first: PdfInput, request: FormsFillRequest): Promise<PdfOutput[]> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(first.bytes, { updateMetadata: false, ignoreEncryption: true });
  } catch {
    throw new ToolError('invalidPdf');
  }
  const form = doc.getForm();
  for (const field of form.getFields()) {
    const value = request.values[field.getName()];
    if (typeof value !== 'string') continue;
    if (field instanceof PDFTextField) {
      field.setText(value);
    } else if (field instanceof PDFCheckBox) {
      if (value === 'true') field.check();
      else field.uncheck();
    } else if (field instanceof PDFDropdown) {
      const option = field.getOptions().find((candidate) => candidate === value);
      if (option) {
        field.select(option);
      }
    } else if (field instanceof PDFRadioGroup) {
      field.select(value);
    }
  }
  if (request.flatten) {
    try {
      form.flatten();
    } catch {
      // Many PDFs cannot be flattened in place; the filled copy is still saved.
    }
  } else {
    try {
      form.updateFieldAppearances();
    } catch {
      // Older forms may refuse regeneration; values are still written.
    }
  }
  return [output(`${baseName(first.name)}-filled.pdf`, await doc.save())];
}

// ---------------------------------------------------------------------------
// Repair
// ---------------------------------------------------------------------------

export async function repairPdf(first: PdfInput): Promise<PdfOutput[]> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(first.bytes, {
      updateMetadata: false,
      ignoreEncryption: true,
      throwOnInvalidObject: false,
    } as Parameters<typeof PDFDocument.load>[1]);
  } catch {
    throw new ToolError('invalidPdf');
  }
  const pageCount = doc.getPageCount();
  if (pageCount === 0) throw new ToolError('invalidPdf');
  const bytes = await doc.save({ useObjectStreams: false, addDefaultPage: false });
  return [output(`${baseName(first.name)}-repaired.pdf`, bytes)];
}

// ---------------------------------------------------------------------------
// Document rendering (Markdown / text / HTML blocks → PDF)
// ---------------------------------------------------------------------------

export type DocRenderOptions = {
  pageSize: 'a4' | 'letter';
  margin: number;
  fontSize: number;
};

const SHEETS: Record<'a4' | 'letter', { width: number; height: number }> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};

export async function renderDocBlocks(
  blocks: DocBlock[],
  options: DocRenderOptions,
  resources: PdfResources,
  progress: Progress,
): Promise<Uint8Array> {
  if (blocks.length === 0) throw new ToolError('emptyOutput');
  const usesBengali = blocks.some((block) => containsBengali(block.text));
  if (blocks.some((block) => containsBengali(block.text) && hasUnsupportedPdfText(block.text))) {
    throw new ToolError('unsupportedText');
  }

  const doc = await PDFDocument.create();
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const helveticaOblique = await doc.embedFont(StandardFonts.HelveticaOblique);
  const courier = await doc.embedFont(StandardFonts.Courier);
  const bengaliFont = usesBengali
    ? await embedBengaliFont(doc, resources.bengaliFontBytes ?? new Uint8Array())
    : undefined;
  const fontBytes = resources.bengaliFontBytes ?? new Uint8Array();

  const sheet = SHEETS[options.pageSize] ?? SHEETS.a4;
  const margin = Math.min(120, Math.max(0, options.margin));
  const maxWidth = sheet.width - margin * 2;
  const baseSize = Math.min(28, Math.max(8, options.fontSize));
  const leading = 1.45;

  let page: PDFPage = doc.addPage([sheet.width, sheet.height]);
  let y = sheet.height - margin;

  const newPage = () => {
    page = doc.addPage([sheet.width, sheet.height]);
    y = sheet.height - margin;
  };

  const drawSingle = (
    text: string,
    font: PDFFont,
    size: number,
    x: number,
    baselineY: number,
    color: ReturnType<typeof rgb>,
  ) => {
    if (containsBengali(text) && bengaliFont) {
      drawShapedText(page, text, bengaliFont, shapeBengaliText(text, fontBytes), {
        x,
        y: baselineY,
        size,
        rotate: 0,
        color,
        opacity: 1,
        lineHeight: size * leading,
      });
      return;
    }
    page.drawText(text, {
      x,
      y: baselineY,
      size,
      font,
      color,
    });
  };

  const drawLines = (
    lines: string[],
    optionsLine: { font: PDFFont; size: number; indent: number; color: ReturnType<typeof rgb> },
  ) => {
    const { font, size, indent, color } = optionsLine;
    const height = size * leading;
    for (const line of lines) {
      if (!line) continue;
      if (y - height < margin) newPage();
      y -= height;
      drawSingle(line, font, size, margin + indent, y + size * 0.25, color);
    }
  };

  const wrap = (text: string, font: PDFFont, size: number, width: number): string[] => {
    const approxCharWidth = size * (containsBengali(text) ? 0.55 : 0.5);
    const charactersPerLine = Math.max(4, Math.floor(width / approxCharWidth));
    const lines: string[] = [];
    let current = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const candidate = current ? `${current} ${word}` : word;
      if (containsBengali(text)) {
        if (candidate.length <= charactersPerLine) {
          current = candidate;
        } else {
          if (current) lines.push(current);
          current = word;
        }
        continue;
      }
      let fits = true;
      try {
        fits = font.widthOfTextAtSize(candidate, size) <= width;
      } catch {
        fits = candidate.length <= charactersPerLine;
      }
      if (fits) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  let numberCounter = 0;
  for (const [index, block] of blocks.entries()) {
    if (index % 20 === 0) progress(Math.min(0.9, (index / blocks.length) * 0.85));
    switch (block.type) {
      case 'heading': {
        numberCounter = 0;
        const multiplier = block.level === 1 ? 1.6 : block.level === 2 ? 1.3 : 1.15;
        const size = Math.min(baseSize * multiplier, 36);
        y -= size * 0.6;
        drawLines(wrap(block.text, helveticaBold, size, maxWidth), {
          font: helveticaBold,
          size,
          indent: 0,
          color: rgb(0, 0, 0),
        });
        y -= size * 0.3;
        break;
      }
      case 'paragraph': {
        drawLines(wrap(block.text, helvetica, baseSize, maxWidth), {
          font: helvetica,
          size: baseSize,
          indent: 0,
          color: rgb(0, 0, 0),
        });
        y -= baseSize * 0.6;
        break;
      }
      case 'bullet': {
        numberCounter = 0;
        const indent = baseSize * 1.2;
        if (y - baseSize * leading < margin) newPage();
        const markerY = y - baseSize * leading;
        page.drawRectangle({
          x: margin + baseSize * 0.15,
          y: markerY + baseSize * 0.3,
          width: baseSize * 0.28,
          height: baseSize * 0.28,
          color: rgb(0, 0, 0),
        });
        drawLines(wrap(block.text, helvetica, baseSize, maxWidth - indent), {
          font: helvetica,
          size: baseSize,
          indent,
          color: rgb(0, 0, 0),
        });
        y -= baseSize * 0.35;
        break;
      }
      case 'number': {
        numberCounter += 1;
        const indent = baseSize * 1.8;
        if (y - baseSize * leading < margin) newPage();
        const markerY = y - baseSize * leading;
        drawSingle(
          `${numberCounter}.`,
          helvetica,
          baseSize,
          margin,
          markerY + baseSize * 0.25,
          rgb(0, 0, 0),
        );
        drawLines(wrap(block.text, helvetica, baseSize, maxWidth - indent), {
          font: helvetica,
          size: baseSize,
          indent,
          color: rgb(0, 0, 0),
        });
        y -= baseSize * 0.35;
        break;
      }
      case 'code': {
        const size = Math.max(8, baseSize - 2);
        const height = size * 1.4;
        const lines = wrap(block.text, courier, size, maxWidth - baseSize);
        const boxTop = y;
        for (const line of lines) {
          if (y - height < margin) newPage();
          y -= height;
          page.drawText(line, {
            x: margin + baseSize * 0.6,
            y: y + size * 0.2,
            size,
            font: courier,
            color: rgb(0.12, 0.12, 0.12),
          });
        }
        page.drawRectangle({
          x: margin,
          y: y - size * 0.35,
          width: maxWidth,
          height: Math.max(height, boxTop - y + size * 0.5),
          color: rgb(0.93, 0.93, 0.93),
          opacity: 0.4,
        });
        y -= size * 0.6;
        break;
      }
      case 'quote': {
        const indent = baseSize * 1.5;
        if (y - baseSize * leading < margin) newPage();
        const topBefore = y;
        drawLines(wrap(block.text, helveticaOblique, baseSize, maxWidth - indent), {
          font: helveticaOblique,
          size: baseSize,
          indent,
          color: rgb(0.28, 0.28, 0.28),
        });
        page.drawRectangle({
          x: margin,
          y: y - baseSize * 0.3,
          width: 2.5,
          height: Math.max(baseSize * leading, topBefore - y),
          color: rgb(0.65, 0.65, 0.65),
        });
        y -= baseSize * 0.6;
        break;
      }
    }
  }

  progress(0.95);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  progress(1);
  if (doc.getPageCount() > DOC_MAX_PAGES) throw new ToolError('tooManyOutputs');
  return bytes;
}
