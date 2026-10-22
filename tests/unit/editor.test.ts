import { readFileSync } from 'node:fs';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import {
  bytesFromLatin1,
  countTextShows,
  latin1FromBytes,
  removeTextShows,
} from '@/tools/pdf/editor-content';
import {
  countPageTextOperators,
  exportEditedPdf,
  readPageTextContent,
  type EditorTextItem,
} from '@/tools/pdf/editor';
import { ToolError } from '@/tools/tool-error';

async function makeEditablePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage([400, 500]);
  first.drawText('Remove me', { x: 40, y: 440, size: 18, font });
  first.drawText('Keep me', { x: 40, y: 400, size: 18, font });
  const second = doc.addPage([400, 500]);
  second.drawText('Untouched page', { x: 40, y: 440, size: 18, font });
  return doc.save();
}

const BENGALI_FONT = new Uint8Array(readFileSync('public/fonts/NotoSansBengali-Variable.ttf'));

async function extractText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocument({
    data: new Uint8Array(bytes),
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: 0,
  }).promise;
  const page = await pdf.getPage(1);
  const content = await page.getTextContent();
  return content.items.map((item) => ('str' in item ? item.str : '')).join('');
}

function addedText(): EditorTextItem {
  return {
    id: 'added-text',
    page: 1,
    type: 'text',
    x: 80,
    y: 300,
    width: 180,
    height: 20,
    text: 'Added text',
    fontSize: 18,
    color: '#153b3b',
    opacity: 1,
  };
}

describe('PDF content stream text removal', () => {
  it('counts Tj, TJ, quote and double-quote operators', () => {
    const content =
      'BT /F1 12 Tf 10 10 Td (One) Tj [(Two) -120 (Three)] TJ (Four) \' 1 2 (Five) " ET';
    expect(countTextShows(content).count).toBe(4);
  });

  it('removes operands with Tj and TJ and replaces quote operators with T*', () => {
    const content =
      'BT /F1 12 Tf 10 10 Td (One) Tj [(Two) -120 (Three)] TJ (Four) \' 1 2 (Five) " ET';
    const result = removeTextShows(content, new Set([0, 1]));
    expect(result.removed).toBe(2);
    expect(result.content).not.toContain('One');
    expect(result.content).not.toContain('Two');
    expect(result.content).not.toContain('Three');
    expect(result.content).toContain('(Four)');
    expect(result.content).toContain('(Five)');
    expect(result.content).toContain("'");

    const quoted = removeTextShows(content, new Set([2, 3]));
    expect(quoted.removed).toBe(2);
    expect(quoted.content).not.toContain('(Four)');
    expect(quoted.content).not.toContain('(Five)');
    expect(quoted.content).toContain('T*');
  });

  it('ignores text-like bytes inside an inline image', () => {
    const content = 'BI /W 1 /H 1 /BPC 8 /CS /G ID \\u0000Tj\\u0000 EI Q';
    expect(countTextShows(content).count).toBe(0);
  });

  it('round-trips latin1 bytes', () => {
    const bytes = Uint8Array.from([0, 1, 65, 128, 233, 255]);
    expect(bytesFromLatin1(latin1FromBytes(bytes))).toEqual(bytes);
  });
});

describe('PDF editor export', () => {
  it('removes selected existing text, adds text and leaves untouched pages alone', async () => {
    const source = await makeEditablePdf();
    expect(await countPageTextOperators(source)).toEqual([2, 1]);
    const untouchedBefore = await readPageTextContent(source, 2);

    const result = await exportEditedPdf(source, {
      items: [addedText()],
      removals: [{ page: 1, index: 0 }],
    });

    expect(result.removedTexts).toBe(1);
    expect(result.changedPages).toEqual([1]);
    const firstPage = await readPageTextContent(result.bytes, 1);
    // pdf-lib writes hexadecimal strings; 52656... is "Remove me" etc.
    expect(firstPage).not.toContain('52656D6F7665206D65');
    expect(firstPage).toContain('4B656570206D65');
    expect(firstPage).toContain('41646465642074657874');
    expect(await readPageTextContent(result.bytes, 2)).toBe(untouchedBefore);
    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getPageCount()).toBe(2);
  });

  it('shapes Bengali text and writes the logical string as ActualText', async () => {
    const source = await makeEditablePdf();
    const result = await exportEditedPdf(
      source,
      {
        items: [{ ...addedText(), text: 'বাংলা যুক্তাক্ষর' }],
        removals: [],
      },
      undefined,
      { bengaliFontBytes: BENGALI_FONT },
    );

    const content = (await readPageTextContent(result.bytes, 1)).toUpperCase();
    // ActualText carries the logical Unicode string while the glyphs keep their
    // shaped visual positions.
    expect(content).toContain('FEFF');
    expect(content).toContain('09AC09BE098209B209BE');
    expect(content).toContain('09AF09C1099509CD09A409BE099509CD09B709B0');
    expect(result.changedPages).toEqual([1]);

    // PDF.js ignores ActualText, so use a word without a pre-base vowel for
    // the Unicode round-trip check. Complex clusters are covered above.
    expect(await extractText(result.bytes)).toContain('বাংলা');
  });

  it('fails clearly when Bengali text has no font resource', async () => {
    const source = await makeEditablePdf();
    await expect(
      exportEditedPdf(source, {
        items: [{ ...addedText(), text: 'বাংলা' }],
        removals: [],
      }),
    ).rejects.toMatchObject({ code: 'unsupportedText' });
  });

  it('rejects text outside the embedded font coverage', async () => {
    const source = await makeEditablePdf();
    await expect(
      exportEditedPdf(source, {
        items: [{ ...addedText(), text: 'Hello 👋' }],
        removals: [],
      }),
    ).rejects.toMatchObject({ code: 'unsupportedText' });
  });

  it('refuses an operator index that does not exist', async () => {
    const source = await makeEditablePdf();
    await expect(
      exportEditedPdf(source, {
        items: [],
        removals: [{ page: 1, index: 99 }],
      }),
    ).rejects.toBeInstanceOf(ToolError);
  });

  it('rejects an out-of-range page', async () => {
    const source = await makeEditablePdf();
    await expect(
      exportEditedPdf(source, {
        items: [],
        removals: [{ page: 9, index: 0 }],
      }),
    ).rejects.toBeInstanceOf(ToolError);
  });
});
