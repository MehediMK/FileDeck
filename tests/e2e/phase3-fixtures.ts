import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import type { Download, Page } from '@playwright/test';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

/** Builds a small, valid RGB PNG without extra dependencies. */
export function makePng(width = 100, height = 50): Buffer {
  const rowLength = width * 3 + 1;
  const raw = Buffer.alloc(rowLength * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * rowLength;
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = row + 1 + x * 3;
      raw[offset] = Math.round((x / Math.max(1, width - 1)) * 220) + 20;
      raw[offset + 1] = Math.round((y / Math.max(1, height - 1)) * 180) + 40;
      raw[offset + 2] = 120;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function parsePngSize(buffer: Buffer): { width: number; height: number } {
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('Not a PNG file.');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

export function parseJpegSize(buffer: Buffer): { width: number; height: number } {
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) throw new Error('Not a JPEG file.');
  let offset = 2;
  while (offset < buffer.length - 8) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    if (
      marker === 0xc0 ||
      marker === 0xc1 ||
      marker === 0xc2 ||
      marker === 0xc3 ||
      marker === 0xc5 ||
      marker === 0xc6 ||
      marker === 0xc7 ||
      marker === 0xc9 ||
      marker === 0xca ||
      marker === 0xcb ||
      marker === 0xcd ||
      marker === 0xce ||
      marker === 0xcf
    ) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    if (marker === undefined) break;
    const length = buffer.readUInt16BE(offset + 2);
    offset += 2 + length;
  }
  throw new Error('JPEG size not found.');
}

export async function makePdf(
  pageCount = 2,
  options: { width?: number; height?: number; title?: string; text?: string } = {},
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle(options.title ?? 'Fixture title');
  doc.setAuthor('Fixture author');

  for (let index = 1; index <= pageCount; index += 1) {
    const width = (options.width ?? 300) + index;
    const height = options.height ?? 400;
    const page = doc.addPage([width, height]);
    page.drawText(options.text ?? `Page ${index}`, {
      x: 24,
      y: height - 48,
      size: 16,
      font,
    });
  }

  return Buffer.from(await doc.save());
}

export async function makeProtectedPdf(password: string, pageCount = 2): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let index = 1; index <= pageCount; index += 1) {
    const page = doc.addPage([300, 400]);
    page.drawText(`Secret page ${index}`, { x: 24, y: 350, size: 16, font });
  }
  doc.encrypt({ userPassword: password, ownerPassword: password, algorithm: 'AES-256' });
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

export async function openTool(page: Page, slug: string): Promise<void> {
  await page.goto(`/en/tools/${slug}`);
  await expectToolReady(page);
}

export async function expectToolReady(page: Page): Promise<void> {
  await page.locator('input[type=file]').first().waitFor({ state: 'attached', timeout: 15_000 });
}

export async function upload(
  page: Page,
  files: { name: string; mimeType: string; buffer: Buffer }[],
): Promise<void> {
  await page.locator('input[type=file]').first().setInputFiles(files);
}

export async function runAndWait(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: label, exact: true }).click();
  await page.getByTestId('job-done').waitFor({ state: 'visible', timeout: 60_000 });
}

export async function download(
  page: Page,
  index = 0,
): Promise<{ download: Download; buffer: Buffer }> {
  const promise = page.waitForEvent('download');
  await page.getByTestId('job-download').nth(index).click();
  const downloaded = await promise;
  const path = await downloaded.path();
  if (!path) throw new Error('The download did not produce a file.');
  return { download: downloaded, buffer: readFileSync(path) };
}

export async function downloadAll(page: Page): Promise<Download[]> {
  const buttons = page.getByTestId('job-download');
  const count = await buttons.count();
  const results: Download[] = [];
  for (let index = 0; index < count; index += 1) {
    const promise = page.waitForEvent('download');
    await buttons.nth(index).click();
    results.push(await promise);
  }
  return results;
}
