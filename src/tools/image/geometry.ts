import { ToolError } from '@/tools/tool-error';

export type ImageDimensions = { width: number; height: number };
export type ImageFormat = 'jpeg' | 'png' | 'webp';

export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_IMAGE_SIDE = 16_384;

export function imageMime(format: ImageFormat): string {
  return `image/${format}`;
}

export function imageExtension(format: ImageFormat): string {
  return format === 'jpeg' ? 'jpg' : format;
}

export function formatFromMime(mime: string): ImageFormat | null {
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpeg';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return null;
}

export function formatForFile(mime: string): ImageFormat {
  return formatFromMime(mime) ?? 'png';
}

export function validateDimensions(width: number, height: number): ImageDimensions {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    !Number.isInteger(width) ||
    !Number.isInteger(height)
  ) {
    throw new ToolError('invalidRange');
  }
  if (width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE || width * height > MAX_IMAGE_PIXELS) {
    throw new ToolError('tooLarge');
  }
  return { width, height };
}

export type ResizeOptions = {
  mode: 'pixels' | 'percent';
  width: number;
  height: number;
  percent: number;
  lock: boolean;
};

/** Aspect ratio width / height. */
export function aspectRatio(info: ImageDimensions): number {
  return info.width / info.height;
}

export function calculateResize(source: ImageDimensions, options: ResizeOptions): ImageDimensions {
  if (options.mode === 'percent') {
    if (!Number.isFinite(options.percent) || options.percent <= 0) {
      throw new ToolError('invalidRange');
    }
    return validateDimensions(
      Math.max(1, Math.round((source.width * options.percent) / 100)),
      Math.max(1, Math.round((source.height * options.percent) / 100)),
    );
  }

  let width = Number.isFinite(options.width) ? Math.round(options.width) : 0;
  let height = Number.isFinite(options.height) ? Math.round(options.height) : 0;
  if (width <= 0 && height <= 0) throw new ToolError('invalidRange');
  if (width <= 0) width = Math.max(1, Math.round(height * aspectRatio(source)));
  if (height <= 0) height = Math.max(1, Math.round(width / aspectRatio(source)));

  return validateDimensions(width, height);
}

/** Height to pair with a width when the aspect ratio is locked. */
export function heightForWidth(source: ImageDimensions, width: number): number {
  return Math.max(1, Math.round(width / aspectRatio(source)));
}

export function widthForHeight(source: ImageDimensions, height: number): number {
  return Math.max(1, Math.round(height * aspectRatio(source)));
}

export type CropOptions = { x: number; y: number; width: number; height: number };

export function calculateCrop(source: ImageDimensions, options: CropOptions): CropOptions {
  const crop = {
    x: Math.round(options.x),
    y: Math.round(options.y),
    width: Math.round(options.width),
    height: Math.round(options.height),
  };
  if (
    crop.x < 0 ||
    crop.y < 0 ||
    crop.width < 1 ||
    crop.height < 1 ||
    crop.x + crop.width > source.width ||
    crop.y + crop.height > source.height
  ) {
    throw new ToolError('invalidRange');
  }
  validateDimensions(crop.width, crop.height);
  return crop;
}

/** Largest centred crop for a fixed aspect ratio. */
export function cropForAspect(source: ImageDimensions, ratio: number): CropOptions {
  if (!Number.isFinite(ratio) || ratio <= 0) throw new ToolError('invalidRange');
  const sourceRatio = aspectRatio(source);
  if (sourceRatio > ratio) {
    const width = Math.max(1, Math.round(source.height * ratio));
    return {
      x: Math.round((source.width - width) / 2),
      y: 0,
      width,
      height: source.height,
    };
  }
  const height = Math.max(1, Math.round(source.width / ratio));
  return {
    x: 0,
    y: Math.round((source.height - height) / 2),
    width: source.width,
    height,
  };
}

export function centeredCrop(source: ImageDimensions, width: number, height: number): CropOptions {
  const safe = validateDimensions(Math.round(width), Math.round(height));
  return {
    x: Math.max(0, Math.round((source.width - safe.width) / 2)),
    y: Math.max(0, Math.round((source.height - safe.height) / 2)),
    width: safe.width,
    height: safe.height,
  };
}

export function rotatedDimensions(
  source: ImageDimensions,
  angle: 0 | 90 | 180 | 270,
): ImageDimensions {
  return angle === 90 || angle === 270
    ? { width: source.height, height: source.width }
    : { width: source.width, height: source.height };
}

export function scaledDownWidth(source: ImageDimensions, maxWidth: number): ImageDimensions {
  if (!Number.isFinite(maxWidth) || maxWidth <= 0 || source.width <= maxWidth) return source;
  return validateDimensions(
    Math.round(maxWidth),
    Math.max(1, Math.round((source.height * maxWidth) / source.width)),
  );
}
