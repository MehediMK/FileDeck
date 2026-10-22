import { describe, expect, it } from 'vitest';
import { safeBaseName } from '@/lib/download';

describe('safeBaseName', () => {
  it('removes the extension and replaces unsafe separators', () => {
    expect(safeBaseName('My report.pdf')).toBe('My-report');
  });

  it('keeps Bengali letters', () => {
    expect(safeBaseName('আমার লেখা.txt')).toBe('আমার-লেখা');
  });

  it('strips leading and trailing punctuation', () => {
    expect(safeBaseName('__draft__ .md')).toBe('draft');
  });

  it('falls back when nothing usable remains', () => {
    expect(safeBaseName('***')).toBe('file');
    expect(safeBaseName('   ', 'untitled')).toBe('untitled');
  });
});
