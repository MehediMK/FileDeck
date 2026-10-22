import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shapeBengaliText } from '@/tools/pdf/bengali';
import { ToolError } from '@/tools/tool-error';

const BENGALI_FONT = new Uint8Array(readFileSync('public/fonts/NotoSansBengali-Variable.ttf'));

describe('Bengali shaping', () => {
  it('keeps the OpenType offsets that place marks and reph', () => {
    const shaped = shapeBengaliText('যুক্তাক্ষর স্বরবর্ণ', BENGALI_FONT);
    expect(shaped.glyphs.length).toBeGreaterThan(8);
    expect(shaped.glyphs.some((glyph) => glyph.xOffset < 0 && glyph.advance === 0)).toBe(true);
    expect(shaped.glyphs.some((glyph) => glyph.yOffset !== 0)).toBe(true);
  });

  it('rejects accepted punctuation that the font does not contain', () => {
    expect(() => shapeBengaliText('বাংলা \u2011', BENGALI_FONT)).toThrowError(/unsupported/i);
  });

  it('tracks explicit line breaks for editor text', () => {
    const shaped = shapeBengaliText('এক\nদুই', BENGALI_FONT);
    expect(shaped.lines).toEqual(['এক', 'দুই']);
    expect(new Set(shaped.glyphs.map((glyph) => glyph.line))).toEqual(new Set([0, 1]));
  });

  it('rejects a missing font instead of drawing glyph ids', () => {
    try {
      shapeBengaliText('বাংলা', new Uint8Array());
      throw new Error('expected shaping to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(ToolError);
      expect(error).toMatchObject({ code: 'unsupportedText' });
    }
  });
});
