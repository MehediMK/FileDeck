import { toToolError } from '../tools/tool-error';
import {
  formatForFile,
  imageMime,
  scaledDownWidth,
  validateDimensions,
  type ImageDimensions,
  type ImageFormat,
} from '../tools/image/geometry';
import type {
  ImageOperation,
  ImageWorkerRequest,
  ImageWorkerResponse,
} from '../tools/image/protocol';

type WorkerScope = {
  onmessage: ((event: MessageEvent<ImageWorkerRequest>) => void) | null;
  postMessage: (message: ImageWorkerResponse, transfer?: Transferable[]) => void;
};

const scope = self as unknown as WorkerScope;

function clampQuality(value: number): number {
  if (!Number.isFinite(value)) return 0.85;
  return Math.min(0.98, Math.max(0.1, value));
}

function makeCanvas(
  width: number,
  height: number,
): {
  canvas: OffscreenCanvas;
  context: OffscreenCanvasRenderingContext2D;
} {
  const size = validateDimensions(width, height);
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  return { canvas, context };
}

async function encode(
  canvas: OffscreenCanvas,
  format: ImageFormat,
  quality: number,
): Promise<ArrayBuffer> {
  const blob = await canvas.convertToBlob({
    type: imageMime(format),
    ...(format === 'png' ? {} : { quality: clampQuality(quality) }),
  });
  return blob.arrayBuffer();
}

function fillForJpeg(context: OffscreenCanvasRenderingContext2D, format: ImageFormat): void {
  if (format !== 'jpeg') return;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
}

async function runOperation(
  bitmap: ImageBitmap,
  mime: string,
  operation: ImageOperation,
  progress: (value: number) => void,
): Promise<{ bytes: ArrayBuffer; mime: string; width: number; height: number }> {
  const source: ImageDimensions = { width: bitmap.width, height: bitmap.height };
  const sourceFormat = formatForFile(mime);
  progress(0.2);

  if (operation.kind === 'resize') {
    const size = validateDimensions(operation.width, operation.height);
    const { canvas, context } = makeCanvas(size.width, size.height);
    fillForJpeg(context, sourceFormat);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    progress(0.65);
    const bytes = await encode(canvas, sourceFormat, 0.92);
    progress(1);
    return { bytes, mime: imageMime(sourceFormat), width: size.width, height: size.height };
  }

  if (operation.kind === 'crop') {
    const crop = operation.crop;
    const size = validateDimensions(crop.width, crop.height);
    const { canvas, context } = makeCanvas(size.width, size.height);
    fillForJpeg(context, sourceFormat);
    context.drawImage(
      bitmap,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      size.width,
      size.height,
    );
    progress(0.65);
    const bytes = await encode(canvas, sourceFormat, 0.92);
    progress(1);
    return { bytes, mime: imageMime(sourceFormat), width: size.width, height: size.height };
  }

  if (operation.kind === 'compress') {
    const size = scaledDownWidth(source, operation.maxWidth);
    const { canvas, context } = makeCanvas(size.width, size.height);
    fillForJpeg(context, operation.format);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    progress(0.65);
    const bytes = await encode(canvas, operation.format, operation.quality);
    progress(1);
    return {
      bytes,
      mime: imageMime(operation.format),
      width: size.width,
      height: size.height,
    };
  }

  if (operation.kind === 'convert') {
    const { canvas, context } = makeCanvas(source.width, source.height);
    fillForJpeg(context, operation.format);
    context.drawImage(bitmap, 0, 0);
    progress(0.65);
    const bytes = await encode(canvas, operation.format, operation.quality);
    progress(1);
    return {
      bytes,
      mime: imageMime(operation.format),
      width: source.width,
      height: source.height,
    };
  }

  const rotated =
    operation.angle === 90 || operation.angle === 270
      ? { width: source.height, height: source.width }
      : source;
  const { canvas, context } = makeCanvas(rotated.width, rotated.height);
  fillForJpeg(context, operation.format);
  context.translate(rotated.width / 2, rotated.height / 2);
  context.rotate((operation.angle * Math.PI) / 180);
  context.scale(operation.flipHorizontal ? -1 : 1, operation.flipVertical ? -1 : 1);
  context.drawImage(bitmap, -source.width / 2, -source.height / 2, source.width, source.height);
  progress(0.65);
  const bytes = await encode(canvas, operation.format, operation.quality);
  progress(1);
  return {
    bytes,
    mime: imageMime(operation.format),
    width: rotated.width,
    height: rotated.height,
  };
}

scope.onmessage = async (event) => {
  const request = event.data;
  if (request.type !== 'image') return;

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(new Blob([request.bytes], { type: request.mime }), {
      imageOrientation: 'from-image',
    });
    scope.postMessage({ type: 'progress', value: 0.12 });
    const result = await runOperation(bitmap, request.mime, request.operation, (value) => {
      scope.postMessage({ type: 'progress', value });
    });
    const response: ImageWorkerResponse = { type: 'result', result };
    scope.postMessage(response, [result.bytes]);
  } catch (error) {
    scope.postMessage({ type: 'error', code: toToolError(error, 'invalidImage').code });
  } finally {
    bitmap?.close();
  }
};
