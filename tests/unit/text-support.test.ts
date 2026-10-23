import { describe, expect, it } from 'vitest';
import { containsBengali, hasUnsupportedPdfText } from '@/tools/pdf/text-support';

describe('PDF text support', () => {
  it('detects Bengali script and joiners', () => {
    expect(containsBengali('বাংলা')).toBe(true);
    expect(containsBengali('ক্ষ\u200c')).toBe(true);
    expect(containsBengali('FilePolish')).toBe(false);
  });

  it('accepts Latin, Bengali and common typographic punctuation', () => {
    for (const text of [
      'FilePolish',
      'বাংলা যুক্তাক্ষর',
      'FilePolish — বাংলা',
      '“সঠিক” ফাইল',
      'মূল্য ₹১০',
      'Line one\nLine two',
    ]) {
      expect(hasUnsupportedPdfText(text), text).toBe(false);
    }
  });

  it('rejects scripts and symbols the embedded fonts cannot draw', () => {
    for (const text of ['Hello 👋', 'مرحبا', 'नमस्ते', '日本語']) {
      expect(hasUnsupportedPdfText(text), text).toBe(true);
    }
  });
});
