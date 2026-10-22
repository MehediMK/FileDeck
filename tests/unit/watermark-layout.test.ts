import { describe, expect, it } from 'vitest';
import { fitWatermark, rotatedBounds } from '@/tools/pdf/watermark-layout';

describe('watermark layout', () => {
  it('keeps a short label at its requested size', () => {
    const placement = fitWatermark(120, 40, 400, 500, 0, 40);
    expect(placement.fontSize).toBe(40);
    expect(placement.x).toBe(140);
    expect(placement.y).toBe(230);
  });

  it('shrinks a long label to fit the page', () => {
    const placement = fitWatermark(1000, 40, 400, 500, 0, 40);
    expect(placement.fontSize).toBeLessThan(40);
    expect(placement.width).toBeLessThanOrEqual(352 + 1e-6);
    expect(placement.x).toBe(24);
  });

  it('centres the rotated bounding box on the page', () => {
    const angle = 45;
    const placement = fitWatermark(900, 50, 400, 500, angle, 48);
    const radians = (angle * Math.PI) / 180;
    const centreX =
      placement.x +
      (placement.width / 2) * Math.cos(radians) -
      (placement.height / 2) * Math.sin(radians);
    const centreY =
      placement.y +
      (placement.width / 2) * Math.sin(radians) +
      (placement.height / 2) * Math.cos(radians);

    expect(centreX).toBeCloseTo(200, 5);
    expect(centreY).toBeCloseTo(250, 5);
    expect(rotatedBounds(placement.width, placement.height, angle).width).toBeLessThanOrEqual(
      352 + 1e-6,
    );
    expect(rotatedBounds(placement.width, placement.height, angle).height).toBeLessThanOrEqual(
      452 + 1e-6,
    );
  });

  it('never enlarges text', () => {
    expect(fitWatermark(10, 5, 400, 500, 30, 12).fontSize).toBe(12);
  });
});
