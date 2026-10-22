import { describe, expect, it } from 'vitest';
import { collectPageText, joinPageTexts } from '@/tools/pdf/text';
import { dpiToScale, outputBaseName, safeCanvasSize } from '@/tools/pdf/render-math';
import { ToolError } from '@/tools/tool-error';

describe('PDF text collection', () => {
  it('joins positioned fragments and keeps explicit line endings', () => {
    expect(
      collectPageText([
        { str: 'Hello' },
        { str: 'world' },
        { str: '', hasEOL: true },
        { str: 'Second line' },
      ]),
    ).toBe('Hello world\nSecond line');
  });

  it('does not double spaces already present in fragments', () => {
    expect(collectPageText([{ str: 'Hello ' }, { str: 'world' }])).toBe('Hello world');
  });

  it('joins pages with a blank line and drops empty pages', () => {
    expect(joinPageTexts(['One', '', 'Two'])).toBe('One\n\nTwo');
  });
});

describe('PDF render math', () => {
  it('converts DPI to a PDF scale', () => {
    expect(dpiToScale(72)).toBe(1);
    expect(dpiToScale(150)).toBeCloseTo(2.0833, 3);
    expect(() => dpiToScale(12)).toThrow(ToolError);
  });

  it('keeps normal canvases at the requested scale', () => {
    expect(safeCanvasSize(595, 842, 2)).toEqual({
      width: 1190,
      height: 1684,
      scale: 2,
    });
  });

  it('scales down canvases that would exceed the pixel limit', () => {
    const size = safeCanvasSize(2000, 2000, 10);
    expect(size.width * size.height).toBeLessThanOrEqual(40_100_000);
    expect(size.scale).toBeLessThan(10);
  });

  it('normalises output names', () => {
    expect(outputBaseName('My Report.PDF')).toBe('my-report');
    expect(outputBaseName('---')).toBe('document');
  });
});
