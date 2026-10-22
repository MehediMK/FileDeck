import { readFileSync } from 'node:fs';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { readPageTextContent } from '@/tools/pdf/editor';
import {
  inspectPdf,
  runPdfOperation,
  type PdfInput,
  type PdfOperation,
} from '@/tools/pdf/operations';
import { ToolError } from '@/tools/tool-error';

const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2ZQAAAABJRU5ErkJggg==';

async function makePdf(pageCount = 3, width = 300, height = 400): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle('Fixture title');
  doc.setAuthor('Fixture author');
  for (let index = 1; index <= pageCount; index += 1) {
    const page = doc.addPage([width + index, height]);
    page.drawText(`Page ${index}`, { x: 24, y: height - 40, size: 14, font });
  }
  return doc.save();
}

async function pageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

function input(bytes: Uint8Array, name = 'fixture.pdf'): PdfInput {
  return { name, bytes };
}

const BENGALI_FONT = new Uint8Array(readFileSync('public/fonts/NotoSansBengali-Variable.ttf'));

async function run(operation: PdfOperation, files: PdfInput[]) {
  return runPdfOperation(operation, files, undefined, { bengaliFontBytes: BENGALI_FONT });
}

describe('PDF operations', () => {
  it('inspects page count and metadata', async () => {
    const info = await inspectPdf(await makePdf(4));
    expect(info.pageCount).toBe(4);
    expect(info.encrypted).toBe(false);
    expect(info.metadata.title).toBe('Fixture title');
    expect(info.metadata.author).toBe('Fixture author');
  });

  it('merges PDFs in the supplied order', async () => {
    const first = await makePdf(2, 200, 300);
    const second = await makePdf(3, 500, 700);
    const [output] = await run({ kind: 'merge' }, [
      input(first, 'first.pdf'),
      input(second, 'second.pdf'),
    ]);

    expect(output?.name).toBe('first-merged.pdf');
    expect(await pageCount(output!.bytes)).toBe(5);

    const merged = await PDFDocument.load(output!.bytes);
    expect(merged.getPage(0).getWidth()).toBe(201);
    expect(merged.getPage(2).getWidth()).toBe(501);
  });

  it('splits by ranges and by every page', async () => {
    const source = await makePdf(5);
    const byRanges = await run({ kind: 'split', mode: 'ranges', ranges: '1-2,3,5' }, [
      input(source),
    ]);
    expect(byRanges.map((output) => output.name)).toEqual([
      'fixture-pages-1-2.pdf',
      'fixture-pages-3.pdf',
      'fixture-pages-5.pdf',
    ]);
    expect(await pageCount(byRanges[0]!.bytes)).toBe(2);

    const each = await run({ kind: 'split', mode: 'each', ranges: '' }, [input(source)]);
    expect(each).toHaveLength(5);
  });

  it('extracts and removes selected pages', async () => {
    const source = await makePdf(4);
    const extracted = await run({ kind: 'extract-pages', pages: '1,3' }, [input(source)]);
    expect(await pageCount(extracted[0]!.bytes)).toBe(2);

    const removed = await run({ kind: 'remove-pages', pages: '2-3' }, [input(source)]);
    expect(await pageCount(removed[0]!.bytes)).toBe(2);

    await expect(
      run({ kind: 'remove-pages', pages: '1-4' }, [input(source)]),
    ).rejects.toMatchObject({ code: 'noPages' });
  });

  it('reorders pages', async () => {
    const source = await makePdf(3, 200, 300);
    const output = await run({ kind: 'organise', order: [3, 1] }, [input(source)]);
    const doc = await PDFDocument.load(output[0]!.bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getWidth()).toBe(203);
    expect(doc.getPage(1).getWidth()).toBe(201);
  });

  it('adds rotation on selected pages', async () => {
    const source = await makePdf(3);
    const output = await run({ kind: 'rotate', angle: 90, pages: '2' }, [input(source)]);
    const doc = await PDFDocument.load(output[0]!.bytes);
    expect(doc.getPage(0).getRotation().angle).toBe(0);
    expect(doc.getPage(1).getRotation().angle).toBe(90);
    expect(doc.getPage(2).getRotation().angle).toBe(0);
  });

  it('adds page numbers and watermarks without breaking the file', async () => {
    const source = await makePdf(2);
    const numbered = await run(
      {
        kind: 'page-numbers',
        pages: '1-2',
        position: 'bottom-center',
        start: 1,
        format: 'number-of-total',
        fontSize: 10,
        margin: 24,
      },
      [input(source)],
    );
    expect(await pageCount(numbered[0]!.bytes)).toBe(2);

    const marked = await run(
      {
        kind: 'watermark',
        text: 'DRAFT',
        pages: '1',
        opacity: 0.2,
        fontSize: 40,
        angle: 45,
        color: '#556677',
      },
      [input(source)],
    );
    expect(await pageCount(marked[0]!.bytes)).toBe(2);
  });

  it('shapes and embeds Bengali watermarks', async () => {
    const source = await makePdf(1);
    const output = await run(
      {
        kind: 'watermark',
        text: 'বাংলা যুক্তাক্ষর',
        pages: '1',
        opacity: 0.2,
        fontSize: 40,
        angle: 0,
        color: '#556677',
      },
      [input(source)],
    );
    expect(await pageCount(output[0]!.bytes)).toBe(1);
    expect(output[0]!.bytes.byteLength).toBeGreaterThan(source.byteLength);

    const content = (await readPageTextContent(output[0]!.bytes, 1)).toUpperCase();
    expect(content).toContain('FEFF09AC09BE098209B209BE');
    expect(content).toContain('09AF09C1099509CD09A409BE099509CD09B709B0');
    expect(content).toContain('BDC');
    expect(content).toContain('TJ');
  });

  it('rejects emoji that the embedded font cannot draw', async () => {
    const source = await makePdf(1);
    await expect(
      run(
        {
          kind: 'watermark',
          text: 'Hello 👋',
          pages: '1',
          opacity: 0.2,
          fontSize: 40,
          angle: 0,
          color: '#556677',
        },
        [input(source)],
      ),
    ).rejects.toMatchObject({ code: 'unsupportedText' });
  });

  it('refuses Bengali text when the font was not supplied', async () => {
    const source = await makePdf(1);
    await expect(
      runPdfOperation(
        {
          kind: 'watermark',
          text: 'গোপন',
          pages: '1',
          opacity: 0.2,
          fontSize: 40,
          angle: 0,
          color: '#556677',
        },
        [input(source)],
      ),
    ).rejects.toMatchObject({ code: 'unsupportedText' });
  });

  it('encrypts and decrypts with the right password', async () => {
    const source = await makePdf(2);
    const protectedOutput = await run(
      {
        kind: 'protect',
        userPassword: 'secret123',
        ownerPassword: '',
        allowPrinting: true,
        allowCopying: false,
        allowModifying: false,
      },
      [input(source)],
    );

    const info = await inspectPdf(protectedOutput[0]!.bytes);
    expect(info.encrypted).toBe(true);
    await expect(PDFDocument.load(protectedOutput[0]!.bytes)).rejects.toBeTruthy();

    const unlocked = await run({ kind: 'unlock', password: 'secret123' }, [
      input(protectedOutput[0]!.bytes, 'protected.pdf'),
    ]);
    const doc = await PDFDocument.load(unlocked[0]!.bytes);
    expect(doc.getPageCount()).toBe(2);

    await expect(
      run({ kind: 'unlock', password: 'wrong' }, [input(protectedOutput[0]!.bytes)]),
    ).rejects.toMatchObject({ code: 'wrongPassword' });
  });

  it('updates metadata', async () => {
    const source = await makePdf(1);
    const output = await run(
      {
        kind: 'metadata',
        metadata: {
          title: 'New title',
          author: 'New author',
          subject: 'Subject',
          keywords: 'one, two',
          creator: 'Creator',
          producer: 'Producer',
        },
      },
      [input(source)],
    );
    const doc = await PDFDocument.load(output[0]!.bytes);
    expect(doc.getTitle()).toBe('New title');
    expect(doc.getAuthor()).toBe('New author');
    expect(doc.getKeywords()).toBe('one two');
  });

  it('turns a PNG into one PDF page', async () => {
    const image = Buffer.from(PNG_1X1, 'base64');
    const output = await run({ kind: 'jpg-to-pdf', pageSize: 'a4', margin: 24 }, [
      { name: 'photo.png', bytes: new Uint8Array(image) },
    ]);
    expect(output[0]?.name).toBe('photo-images.pdf');
    expect(await pageCount(output[0]!.bytes)).toBe(1);
  });

  it('rewrites a PDF in safe compression mode', async () => {
    const source = await makePdf(2);
    const output = await run({ kind: 'compress-safe' }, [input(source)]);
    expect(await pageCount(output[0]!.bytes)).toBe(2);
  });

  it('reports empty inputs and invalid ranges with typed errors', async () => {
    await expect(run({ kind: 'merge' }, [])).rejects.toBeInstanceOf(ToolError);
    await expect(
      run({ kind: 'extract-pages', pages: '9' }, [input(await makePdf(2))]),
    ).rejects.toMatchObject({ code: 'invalidRange' });
  });
});
