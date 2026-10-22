import { describe, expect, it } from 'vitest';
import {
  calculateCrop,
  calculateResize,
  centeredCrop,
  cropForAspect,
  formatForFile,
  imageExtension,
  imageMime,
  rotatedDimensions,
  scaledDownWidth,
  validateDimensions,
} from '@/tools/image/geometry';
import { ToolError } from '@/tools/tool-error';

describe('image geometry', () => {
  it('resizes by exact pixels and keeps the ratio when one side is blank', () => {
    expect(
      calculateResize(
        { width: 800, height: 400 },
        { mode: 'pixels', width: 400, height: 200, percent: 100, lock: true },
      ),
    ).toEqual({ width: 400, height: 200 });
    expect(
      calculateResize(
        { width: 800, height: 400 },
        { mode: 'pixels', width: 200, height: 0, percent: 100, lock: true },
      ),
    ).toEqual({ width: 200, height: 100 });
  });

  it('resizes by percentage', () => {
    expect(
      calculateResize(
        { width: 1000, height: 500 },
        { mode: 'percent', width: 0, height: 0, percent: 25, lock: true },
      ),
    ).toEqual({ width: 250, height: 125 });
  });

  it('rejects empty, oversized and non-integer dimensions', () => {
    expect(() =>
      calculateResize(
        { width: 100, height: 100 },
        { mode: 'pixels', width: 0, height: 0, percent: 100, lock: true },
      ),
    ).toThrow(ToolError);
    expect(() =>
      calculateResize(
        { width: 100, height: 100 },
        { mode: 'pixels', width: 20000, height: 100, percent: 100, lock: false },
      ),
    ).toThrow(ToolError);
    expect(() => validateDimensions(10.5, 20)).toThrow(ToolError);
  });

  it('validates and centres crops', () => {
    expect(
      calculateCrop({ width: 100, height: 80 }, { x: 10, y: 10, width: 50, height: 40 }),
    ).toEqual({ x: 10, y: 10, width: 50, height: 40 });
    expect(() =>
      calculateCrop({ width: 100, height: 80 }, { x: 80, y: 0, width: 30, height: 20 }),
    ).toThrow(ToolError);
    expect(centeredCrop({ width: 100, height: 80 }, 50, 40)).toEqual({
      x: 25,
      y: 20,
      width: 50,
      height: 40,
    });
  });

  it('creates the largest centred crop for an aspect ratio', () => {
    expect(cropForAspect({ width: 1000, height: 500 }, 1)).toEqual({
      x: 250,
      y: 0,
      width: 500,
      height: 500,
    });
    expect(cropForAspect({ width: 400, height: 800 }, 16 / 9)).toEqual({
      x: 0,
      y: 288,
      width: 400,
      height: 225,
    });
  });

  it('swaps dimensions for quarter turns', () => {
    expect(rotatedDimensions({ width: 200, height: 100 }, 90)).toEqual({
      width: 100,
      height: 200,
    });
    expect(rotatedDimensions({ width: 200, height: 100 }, 180)).toEqual({
      width: 200,
      height: 100,
    });
  });

  it('scales down to a maximum width without enlarging', () => {
    expect(scaledDownWidth({ width: 1000, height: 500 }, 400)).toEqual({
      width: 400,
      height: 200,
    });
    expect(scaledDownWidth({ width: 300, height: 100 }, 500)).toEqual({
      width: 300,
      height: 100,
    });
    expect(scaledDownWidth({ width: 1000, height: 500 }, 0)).toEqual({
      width: 1000,
      height: 500,
    });
  });

  it('maps formats to mime types and extensions', () => {
    expect(imageMime('jpeg')).toBe('image/jpeg');
    expect(imageExtension('jpeg')).toBe('jpg');
    expect(formatForFile('image/webp')).toBe('webp');
    expect(formatForFile('')).toBe('png');
  });
});
