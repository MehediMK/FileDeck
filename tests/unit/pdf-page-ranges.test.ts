import { describe, expect, it } from 'vitest';
import {
  allPages,
  formatPageRanges,
  parsePageOrder,
  parsePageSelection,
  parseRangeGroups,
} from '@/tools/pdf/page-ranges';
import { ToolError } from '@/tools/tool-error';

describe('page range parsing', () => {
  it('parses single pages and closed ranges in input order', () => {
    expect(parsePageSelection('3, 1-2, 5', 8)).toEqual([3, 1, 2, 5]);
    expect(parsePageSelection('1–3', 5)).toEqual([1, 2, 3]);
  });

  it('accepts Bengali digits and semicolons', () => {
    expect(parsePageSelection('১-৩; ৫', 6)).toEqual([1, 2, 3, 5]);
  });

  it('removes duplicates without reordering', () => {
    expect(parsePageSelection('2, 1-3', 5)).toEqual([2, 1, 3]);
  });

  it('rejects empty, reversed, zero and out-of-bounds ranges', () => {
    for (const input of ['', '3-1', '0', '8', '1-9', 'abc']) {
      expect(() => parsePageSelection(input, 5)).toThrow(ToolError);
    }
  });

  it('parses range groups as separate outputs', () => {
    expect(parseRangeGroups('1-2, 4, 6-7', 8)).toEqual([[1, 2], [4], [6, 7]]);
  });

  it('validates page orders, duplicates and omissions', () => {
    expect(parsePageOrder('3, 1, 2', 3)).toEqual([3, 1, 2]);
    expect(parsePageOrder('3 1', 4)).toEqual([3, 1]);
    expect(() => parsePageOrder('1,1', 3)).toThrow(ToolError);
    expect(() => parsePageOrder('1,4', 3)).toThrow(ToolError);
    expect(() => parsePageOrder('', 3)).toThrow(ToolError);
  });

  it('formats page lists compactly', () => {
    expect(allPages(4)).toEqual([1, 2, 3, 4]);
    expect(formatPageRanges([1, 2, 3, 5, 7, 8])).toBe('1–3, 5, 7–8');
    expect(formatPageRanges([])).toBe('');
  });
});
