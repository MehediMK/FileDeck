import { describe, expect, it } from 'vitest';
import { ToolError } from '@/tools/tool-error';
import { jsonToXml, xmlToJson, DEFAULT_XML_OPTIONS } from '@/tools/data/xml';
import { describeEpoch, parseDateInput, parseEpochInput } from '@/tools/data/epoch';
import { generateLorem } from '@/tools/data/lorem';
import { splitCsv } from '@/tools/data/csv-split';

describe('xml conversion', () => {
  it('converts XML to JSON with attributes when enabled', () => {
    const json = xmlToJson('<book id="1"><title>Guide</title></book>', {
      ...DEFAULT_XML_OPTIONS,
      indent: 0,
    });
    const parsed = JSON.parse(json) as { book: { '@_id': string; title: string } };
    expect(parsed.book['@_id']).toBe('1');
    expect(parsed.book.title).toBe('Guide');
  });

  it('drops attributes when keepAttributes is off', () => {
    const json = xmlToJson('<book id="1"><title>Guide</title></book>', {
      ...DEFAULT_XML_OPTIONS,
      indent: 0,
      keepAttributes: false,
    });
    const parsed = JSON.parse(json) as { book: object };
    expect(Object.keys(parsed.book)).toEqual(['title']);
  });

  it('maps @_ keys back to attributes and escapes text', () => {
    const xml = jsonToXml(JSON.stringify({ note: { '@_id': 'a', text: 'Rahim & <friends>' } }), {
      ...DEFAULT_XML_OPTIONS,
      indent: 0,
    });
    expect(xml).toContain('<note id="a">');
    expect(xml).toContain('Rahim &amp; &lt;friends&gt;');
  });

  it('wraps multi-key documents in a single root', () => {
    const xml = jsonToXml(JSON.stringify({ a: 1, b: 2 }), { ...DEFAULT_XML_OPTIONS, indent: 0 });
    expect(xml).toMatch(/^<root>/);
    expect(xml.trim().endsWith('</root>')).toBe(true);
  });

  it('reports invalid XML and invalid JSON inputs', () => {
    expect(() => xmlToJson('<broken>')).toThrow(ToolError);
    expect(() => xmlToJson('', DEFAULT_XML_OPTIONS)).toThrow(ToolError);
    expect(() => jsonToXml('{oops}', DEFAULT_XML_OPTIONS)).toThrow(ToolError);
  });
});

describe('epoch converter', () => {
  it('describes a known timestamp', () => {
    const result = describeEpoch(0);
    expect(result.iso).toBe('1970-01-01T00:00:00.000Z');
    expect(result.utc).toBe('1970-01-01 00:00:00 UTC');
    expect(result.weekday).toBe('Thursday');
    expect(result.weekdayBn).toBe('বৃহস্পতিবার');
  });

  it('converts whole-second inputs in both units', () => {
    expect(parseEpochInput('86400', 'seconds').iso).toBe('1970-01-02T00:00:00.000Z');
    expect(parseEpochInput('86400000', 'milliseconds').iso).toBe('1970-01-02T00:00:00.000Z');
  });

  it('parses ISO dates and date-only values as UTC', () => {
    expect(parseDateInput('2026-01-02').iso).toBe('2026-01-02T00:00:00.000Z');
    expect(parseDateInput('2026-01-02T03:04:05Z').epochSeconds).toBe(
      Math.floor(Date.parse('2026-01-02T03:04:05Z') / 1000),
    );
    expect(parseDateInput('2026-01-02T03:04:05').epochSeconds).toBe(
      parseDateInput('2026-01-02T03:04:05Z').epochSeconds,
    );
  });

  it('rejects non-integer and out-of-range timestamps', () => {
    expect(() => parseEpochInput('12.5', 'seconds')).toThrow(ToolError);
    expect(() => parseDateInput('not-a-date')).toThrow(ToolError);
    expect(() => describeEpoch(Number.NaN)).toThrow(ToolError);
  });
});

describe('lorem generator', () => {
  it('starts with the classic opening when asked', () => {
    const text = generateLorem({ paragraphs: 3, sentencesPerParagraph: 3, startWithLorem: true });
    expect(text.startsWith('Lorem ipsum dolor sit amet, consectetur adipiscing elit.')).toBe(true);
    expect(text.split('\n\n')).toHaveLength(3);
  });

  it('is deterministic and clamps invalid counts', () => {
    const options = { paragraphs: 2, sentencesPerParagraph: 4, startWithLorem: true };
    expect(generateLorem(options)).toBe(generateLorem(options));
    const clamped = generateLorem({
      paragraphs: 99,
      sentencesPerParagraph: 1,
      startWithLorem: false,
    });
    expect(clamped.split('\n\n')).toHaveLength(20);
    expect(clamped.startsWith('Lorem ipsum')).toBe(false);
  });
});

describe('csv split', () => {
  const csv = 'name,amount\nRahim,100\nKarim,250\nSalma,90\nNadia,40\nSidr,8\n';

  it('repeats the header in every chunk', () => {
    const result = splitCsv(csv, { rowsPerFile: 2, headerRow: true }, 'orders');
    expect(result.rowsTotal).toBe(5);
    expect(result.chunks).toHaveLength(3);
    const first = result.chunks[0];
    expect(first).toEqual({
      name: 'orders-part-1.csv',
      text: 'name,amount\nRahim,100\nKarim,250\n',
      rows: 2,
    });
    expect(result.chunks[2]?.rows).toBe(1);
    expect(result.chunks.every((chunk) => chunk.text.startsWith('name,amount\n'))).toBe(true);
  });

  it('keeps the header row as data when the option is off', () => {
    const result = splitCsv(csv, { rowsPerFile: 2, headerRow: false }, 'csv');
    expect(result.rowsTotal).toBe(6);
    expect(result.chunks[0]?.text.startsWith('name,amount')).toBe(true);
  });

  it('quotes cells that contain separators', () => {
    const result = splitCsv('a,b\n"Rahim, Md",1\n', { rowsPerFile: 1, headerRow: true }, 'csv');
    expect(result.chunks[0]?.text).toContain('"Rahim, Md"');
  });

  it('rejects invalid input', () => {
    expect(() => splitCsv(csv, { rowsPerFile: 0, headerRow: true }, 'csv')).toThrow(ToolError);
    expect(() => splitCsv('', { rowsPerFile: 2, headerRow: true }, 'csv')).toThrow(ToolError);
  });
});
