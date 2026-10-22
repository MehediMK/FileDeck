export type WatermarkPlacement = {
  fontSize: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Bounding box of a rotated rectangle, used to keep watermarks on the page. */
export function rotatedBounds(
  width: number,
  height: number,
  angle: number,
): { width: number; height: number } {
  const radians = toRadians(angle);
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  return {
    width: width * cos + height * sin,
    height: width * sin + height * cos,
  };
}

/**
 * Fits a watermark inside the page instead of letting a long label rotate off
 * the edge. Text is only reduced, never enlarged. The chosen font size remains
 * the maximum for short labels.
 */
export function fitWatermark(
  textWidth: number,
  textHeight: number,
  pageWidth: number,
  pageHeight: number,
  angle: number,
  fontSize: number,
  padding = 24,
): WatermarkPlacement {
  const availableWidth = Math.max(1, pageWidth - padding * 2);
  const availableHeight = Math.max(1, pageHeight - padding * 2);
  const bounds = rotatedBounds(textWidth, textHeight, angle);
  const scale = Math.min(1, availableWidth / bounds.width, availableHeight / bounds.height);
  const size = Math.max(4, fontSize * scale);
  const width = textWidth * scale;
  const height = textHeight * scale;
  const radians = toRadians(angle);

  return {
    fontSize: size,
    x: pageWidth / 2 - (width / 2) * Math.cos(radians) + (height / 2) * Math.sin(radians),
    y: pageHeight / 2 - (width / 2) * Math.sin(radians) - (height / 2) * Math.cos(radians),
    width,
    height,
  };
}
