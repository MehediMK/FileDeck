import { toToolError, ToolError } from '../tools/tool-error';
import {
  formatForFile,
  imageExtension,
  imageMime,
  scaledDownWidth,
  validateDimensions,
  type ImageDimensions,
  type ImageFormat,
} from '../tools/image/geometry';
import { createZip } from '../tools/data/zip';
import type {
  ImageBatchOperation,
  ImageOperation,
  ImageWorkerInput,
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

type Rgb = { r: number; g: number; b: number };

function hexToRgb(hex: string): Rgb {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match?.[1]) return { r: 255, g: 255, b: 255 };
  const value = match[1];
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

function roundedRectPath(path: Path2D, width: number, height: number, radius: number): void {
  const safe = Math.max(0, Math.min(radius, width / 2, height / 2));
  path.moveTo(0, safe);
  path.arc(0, 0, safe, Math.PI / 2, Math.PI);
  path.arc(width - safe, 0, safe, Math.PI, (Math.PI * 3) / 2);
  path.arc(width - safe, height - safe, safe, (Math.PI * 3) / 2, 0);
  path.arc(0, height - safe, safe, 0, Math.PI / 2);
  path.closePath();
}

function buildFilter(kind: Extract<ImageOperation, { kind: 'edit-effects' }>): string {
  const parts: string[] = [];
  if (kind.grayscale) parts.push('grayscale(1)');
  if (kind.sepia) parts.push('sepia(0.8)');
  if (kind.invert) parts.push('invert(1)');
  parts.push(`brightness(${Math.min(2, Math.max(0.1, kind.brightness))})`);
  parts.push(`contrast(${Math.min(2, Math.max(0.1, kind.contrast))})`);
  parts.push(`saturate(${Math.min(3, Math.max(0, kind.saturation))})`);
  return parts.join(' ');
}

function wrapLines(
  context: OffscreenCanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (context.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = word;
    }
    lines.push(line || paragraph);
  }
  return lines;
}

function drawWrappedText(
  context: OffscreenCanvasRenderingContext2D,
  operation: Extract<ImageOperation, { kind: 'edit-text' }>,
): void {
  const padding = Math.round(context.canvas.width * 0.05);
  const maxWidth = context.canvas.width - padding * 2;
  context.font = `${operation.fontSize}px sans-serif`;
  context.fillStyle = operation.color;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const lines = wrapLines(context, operation.text, maxWidth);
  const lineHeight = operation.fontSize * 1.35;
  const blockHeight = lines.length * lineHeight;
  const positions = {
    top: padding + lineHeight / 2,
    center: context.canvas.height / 2 - blockHeight / 2 + lineHeight / 2,
    bottom: context.canvas.height - padding - blockHeight + lineHeight / 2,
  };
  const startY = positions[operation.position];
  if (startY === undefined) return;
  lines.forEach((line, index) => {
    context.fillText(line, context.canvas.width / 2, startY + index * lineHeight);
  });
}

function drawMemeText(
  context: OffscreenCanvasRenderingContext2D,
  text: string,
  position: 'top' | 'bottom',
): void {
  if (!text.trim()) return;
  const fontSize = Math.round(context.canvas.width / 12);
  context.font = `bold ${fontSize}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = position === 'top' ? 'top' : 'alphabetic';
  context.lineWidth = Math.max(2, fontSize / 12);
  context.strokeStyle = '#000000';
  context.fillStyle = '#ffffff';
  const lines = wrapLines(context, text, context.canvas.width * 0.95).slice(0, 3);
  const lineHeight = fontSize * 1.15;
  lines.forEach((line, index) => {
    const y =
      position === 'top'
        ? fontSize * 0.3 + index * lineHeight
        : context.canvas.height - fontSize * 0.35 - (lines.length - 1 - index) * lineHeight;
    context.strokeText(line, context.canvas.width / 2, y);
    context.fillText(line, context.canvas.width / 2, y);
  });
}

async function decodeBitmap(bytes: ArrayBuffer, mime: string): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([bytes], { type: mime }), { imageOrientation: 'from-image' });
}

async function runBatch(
  files: ImageWorkerInput[],
  operation: ImageBatchOperation,
  progress: (value: number) => void,
): Promise<{ bytes: ArrayBuffer; mime: string; width: number; height: number }> {
  if (files.length < 2) throw new ToolError('invalidInput');
  const bitmaps: { bitmap: ImageBitmap; mime: string }[] = [];
  for (const [index, file] of files.entries()) {
    bitmaps.push({ bitmap: await decodeBitmap(file.bytes, file.mime), mime: file.mime });
    progress(((index + 1) / files.length) * 0.3);
  }

  const gap = Math.max(0, Math.round(operation.gap));
  let output: { bytes: ArrayBuffer; width: number; height: number };
  if (operation.kind === 'combine') {
    const width = Math.max(...bitmaps.map((entry) => entry.bitmap.width));
    const height =
      bitmaps.reduce((total, entry) => total + entry.bitmap.height, 0) + gap * (bitmaps.length - 1);
    const size = validateDimensions(width, height);
    const { canvas, context } = makeCanvas(size.width, size.height);
    if (operation.format === 'jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, size.width, size.height);
    }
    let y = 0;
    for (const entry of bitmaps) {
      const x = Math.round((size.width - entry.bitmap.width) / 2);
      context.drawImage(entry.bitmap, x, y);
      y += entry.bitmap.height + gap;
    }
    progress(0.7);
    output = { bytes: await encode(canvas, operation.format, operation.quality), ...size };
  } else {
    const columns = Math.min(operation.columns, bitmaps.length);
    const rows = Math.ceil(bitmaps.length / columns);
    const cellWidth = Math.max(...bitmaps.map((entry) => entry.bitmap.width));
    const cellHeight = Math.max(...bitmaps.map((entry) => entry.bitmap.height));
    const width = cellWidth * columns + gap * (columns - 1);
    const height = cellHeight * rows + gap * (rows - 1);
    const size = validateDimensions(width, height);
    const { canvas, context } = makeCanvas(size.width, size.height);
    context.fillStyle = operation.background;
    context.fillRect(0, 0, size.width, size.height);
    bitmaps.forEach((entry, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = column * (cellWidth + gap) + Math.round((cellWidth - entry.bitmap.width) / 2);
      const y = row * (cellHeight + gap) + Math.round((cellHeight - entry.bitmap.height) / 2);
      context.drawImage(entry.bitmap, x, y);
    });
    progress(0.7);
    output = { bytes: await encode(canvas, operation.format, operation.quality), ...size };
  }

  for (const entry of bitmaps) entry.bitmap.close();
  return { bytes: output.bytes, mime: imageMime(operation.format), width: output.width, height: output.height };
}

function runPalette(
  bitmap: ImageBitmap,
  count: number,
): { colors: { hex: string; ratio: number }[] } {
  const sampleSide = 64;
  const canvas = new OffscreenCanvas(sampleSide, sampleSide);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new ToolError('invalidImage');
  context.drawImage(bitmap, 0, 0, sampleSide, sampleSide);
  const { data } = context.getImageData(0, 0, sampleSide, sampleSide);

  const buckets = new Map<number, number>();
  let total = 0;
  for (let index = 0; index < data.length; index += 4) {
    const alpha = data[index + 3] ?? 0;
    if (alpha < 16) continue;
    const r = (data[index] ?? 0) >> 3;
    const g = (data[index + 1] ?? 0) >> 3;
    const b = (data[index + 2] ?? 0) >> 3;
    const key = (r << 10) | (g << 5) | b;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
    total += 1;
  }
  const limit = Math.min(10, Math.max(1, Math.floor(count)));
  const toByte = (five: number) => Math.round((five / 31) * 255);
  const colors = [...buckets.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([key, hits]) => {
      const hex =
        '#' +
        [key >> 10, (key >> 5) & 31, key & 31]
          .map((channel) => toByte(channel).toString(16).padStart(2, '0'))
          .join('');
      return { hex, ratio: total === 0 ? 0 : hits / total };
    });
  return { colors: colors.length > 0 ? colors : [{ hex: '#ffffff', ratio: 1 }] };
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

  if (operation.kind === 'edit-text') {
    const { canvas, context } = makeCanvas(source.width, source.height);
    fillForJpeg(context, operation.format);
    context.drawImage(bitmap, 0, 0);
    drawWrappedText(context, operation);
    const bytes = await encode(canvas, operation.format, operation.quality);
    return { bytes, mime: imageMime(operation.format), ...source };
  }

  if (operation.kind === 'edit-border') {
    const frame = Math.min(Math.max(1, Math.round(operation.width)), 200);
    const width = source.width + frame * 2;
    const height = source.height + frame * 2;
    const { canvas, context } = makeCanvas(width, height);
    fillForJpeg(context, operation.format);
    context.fillStyle = operation.color;
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, frame, frame);
    const bytes = await encode(canvas, operation.format, operation.quality);
    return { bytes, mime: imageMime(operation.format), width, height };
  }

  if (operation.kind === 'edit-round') {
    const { canvas, context } = makeCanvas(source.width, source.height);
    const radius = Math.min(source.width, source.height) * (Math.min(50, Math.max(0, operation.radius)) / 100);
    const path = new Path2D();
    roundedRectPath(path, source.width, source.height, radius);
    context.clip(path);
    context.drawImage(bitmap, 0, 0);
    const bytes = await encode(canvas, 'png', operation.quality);
    return { bytes, mime: imageMime('png'), ...source };
  }

  if (operation.kind === 'edit-effects') {
    const { canvas, context } = makeCanvas(source.width, source.height);
    fillForJpeg(context, operation.format);
    context.filter = buildFilter(operation);
    context.drawImage(bitmap, 0, 0);
    context.filter = 'none';
    const bytes = await encode(canvas, operation.format, operation.quality);
    return { bytes, mime: imageMime(operation.format), ...source };
  }

  if (operation.kind === 'edit-transparency') {
    if (operation.mode === 'chroma') {
      const target = hexToRgb(operation.color);
      const { canvas, context } = makeCanvas(source.width, source.height);
      context.drawImage(bitmap, 0, 0);
      const imageData = context.getImageData(0, 0, source.width, source.height);
      const pixels = imageData.data;
      const tolerance = operation.tolerance * operation.tolerance * 3;
      for (let index = 0; index < pixels.length; index += 4) {
        const red = (pixels[index] ?? 0) - target.r;
        const green = (pixels[index + 1] ?? 0) - target.g;
        const blue = (pixels[index + 2] ?? 0) - target.b;
        if (red * red + green * green + blue * blue <= tolerance) {
          pixels[index + 3] = 0;
        }
      }
      context.putImageData(imageData, 0, 0);
      const bytes = await encode(canvas, 'png', operation.quality);
      return { bytes, mime: imageMime('png'), ...source };
    }
    const { canvas, context } = makeCanvas(source.width, source.height);
    fillForJpeg(context, operation.format);
    context.globalAlpha = Math.min(1, Math.max(0.05, operation.opacity));
    context.drawImage(bitmap, 0, 0);
    context.globalAlpha = 1;
    const bytes = await encode(canvas, operation.format, operation.quality);
    return { bytes, mime: imageMime(operation.format), ...source };
  }

  if (operation.kind === 'edit-meme') {
    const { canvas, context } = makeCanvas(source.width, source.height);
    fillForJpeg(context, operation.format);
    context.drawImage(bitmap, 0, 0);
    drawMemeText(context, operation.topText, 'top');
    drawMemeText(context, operation.bottomText, 'bottom');
    const bytes = await encode(canvas, operation.format, operation.quality);
    return { bytes, mime: imageMime(operation.format), ...source };
  }

  if (operation.kind === 'edit-upscale') {
    const size = validateDimensions(source.width * operation.scale, source.height * operation.scale);
    const { canvas, context } = makeCanvas(size.width, size.height);
    fillForJpeg(context, operation.format);
    context.drawImage(
      bitmap,
      0,
      0,
      source.width,
      source.height,
      0,
      0,
      size.width,
      size.height,
    );
    const bytes = await encode(canvas, operation.format, operation.quality);
    return { bytes, mime: imageMime(operation.format), ...size };
  }

  if (operation.kind === 'edit-split') {
    const rows = Math.max(1, Math.floor(operation.rows));
    const columns = Math.max(1, Math.floor(operation.columns));
    if (rows * columns < 2) throw new ToolError('invalidRange');
    if ((source.height % rows !== 0 || source.width % columns !== 0) &&
        (rows > source.height || columns > source.width)) {
      throw new ToolError('invalidRange');
    }
    const tileWidth = Math.max(1, Math.floor(source.width / columns));
    const tileHeight = Math.max(1, Math.floor(source.height / rows));
    const tiles: { name: string; bytes: Uint8Array }[] = [];
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const { canvas, context } = makeCanvas(tileWidth, tileHeight);
        fillForJpeg(context, operation.format);
        context.drawImage(
          bitmap,
          column * tileWidth,
          row * tileHeight,
          tileWidth,
          tileHeight,
          0,
          0,
          tileWidth,
          tileHeight,
        );
        const bytes = await encode(canvas, operation.format, operation.quality);
        tiles.push({
          name: `${operation.baseName}-r${row + 1}-c${column + 1}.${imageExtension(operation.format)}`,
          bytes: new Uint8Array(bytes),
        });
        progress(0.2 + (tiles.length / (rows * columns)) * 0.6);
      }
    }
    const zip = createZip(tiles, 0);
    return {
      bytes: toArrayBuffer(zip),
      mime: 'application/zip',
      width: tileWidth,
      height: tileHeight,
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
  if (request.type === 'image-palette') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await decodeBitmap(request.bytes, request.mime);
      const palette = runPalette(bitmap, request.count);
      scope.postMessage({ type: 'palette', colors: palette.colors });
    } catch (error) {
      scope.postMessage({ type: 'error', code: toToolError(error, 'invalidImage').code });
    } finally {
      bitmap?.close();
    }
    return;
  }

  if (request.type === 'image-batch') {
    try {
      const result = await runBatch(request.files, request.operation, (value) => {
        scope.postMessage({ type: 'progress', value });
      });
      scope.postMessage({ type: 'result', result }, [result.bytes]);
    } catch (error) {
      scope.postMessage({ type: 'error', code: toToolError(error, 'invalidImage').code });
    }
    return;
  }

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

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
