import { expect, test } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import {
  download,
  downloadAll,
  makePdf,
  makePng,
  makeProtectedPdf,
  openTool,
  parseJpegSize,
  parsePngSize,
  runAndWait,
  upload,
} from './phase3-fixtures';

const pdf = (buffer: Buffer) => ({ name: 'source.pdf', mimeType: 'application/pdf', buffer });
const png = (buffer: Buffer, name = 'source.png') => ({ name, mimeType: 'image/png', buffer });

test.describe('PDF tools', () => {
  test('merges PDFs in order', async ({ page }) => {
    await openTool(page, 'merge');
    await upload(page, [
      { name: 'first.pdf', mimeType: 'application/pdf', buffer: await makePdf(2) },
      { name: 'second.pdf', mimeType: 'application/pdf', buffer: await makePdf(3) },
    ]);
    await expect(page.getByText('2 files', { exact: false })).toBeVisible();
    await runAndWait(page, 'Merge PDFs');
    const { buffer, download: file } = await download(page);
    expect(file.suggestedFilename()).toBe('first-merged.pdf');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(5);
  });

  test('splits a PDF by ranges', async ({ page }) => {
    await openTool(page, 'split');
    await upload(page, [pdf(await makePdf(4))]);
    await expect(page.getByLabel('Ranges for each output')).toHaveValue('1-2,3-4');
    await runAndWait(page, 'Split PDF');
    const files = await downloadAll(page);
    expect(files).toHaveLength(2);
    expect((await PDFDocument.load(await downloadBuffer(files[0]!))).getPageCount()).toBe(2);
  });

  test('removes pages', async ({ page }) => {
    await openTool(page, 'remove-pages');
    await upload(page, [pdf(await makePdf(4))]);
    await page.getByLabel('Remove these pages').fill('2-3');
    await runAndWait(page, 'Remove pages');
    const { buffer } = await download(page);
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('extracts pages', async ({ page }) => {
    await openTool(page, 'extract-pages');
    await upload(page, [pdf(await makePdf(4))]);
    await page.getByLabel('Extract these pages').fill('1,4');
    await runAndWait(page, 'Extract pages');
    const { buffer } = await download(page);
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('reorders pages', async ({ page }) => {
    await openTool(page, 'organise');
    await upload(page, [pdf(await makePdf(3))]);
    await page.getByRole('button', { name: 'Move page 3 up' }).click();
    await page.getByRole('button', { name: 'Move page 3 up' }).click();
    await runAndWait(page, 'Save new order');
    const { buffer } = await download(page);
    const doc = await PDFDocument.load(buffer);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getPage(0).getWidth()).toBe(303);
    expect(doc.getPage(1).getWidth()).toBe(301);
  });

  test('compresses strongly through the PDF renderer', async ({ page }) => {
    await openTool(page, 'compress');
    await upload(page, [pdf(await makePdf(2))]);
    await page.getByRole('radio', { name: /Strong/ }).check();
    await runAndWait(page, 'Compress PDF');
    const { buffer } = await download(page);
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('rotates selected pages', async ({ page }) => {
    await openTool(page, 'rotate');
    await upload(page, [pdf(await makePdf(2))]);
    await page.getByLabel('Turn pages').selectOption('90');
    await runAndWait(page, 'Rotate PDF');
    const { buffer } = await download(page);
    const doc = await PDFDocument.load(buffer);
    expect(doc.getPage(0).getRotation().angle).toBe(90);
    expect(doc.getPage(1).getRotation().angle).toBe(90);
  });

  test('adds page numbers', async ({ page }) => {
    await openTool(page, 'page-numbers');
    await upload(page, [pdf(await makePdf(2))]);
    await page.getByLabel('Start at').fill('3');
    await runAndWait(page, 'Add page numbers');
    const { buffer } = await download(page);
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('adds a watermark', async ({ page }) => {
    await openTool(page, 'watermark');
    await upload(page, [pdf(await makePdf(2))]);
    await page.getByLabel('Watermark text').fill('CONFIDENTIAL');
    await runAndWait(page, 'Add watermark');
    const { buffer } = await download(page);
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('protects and unlocks a PDF', async ({ page }) => {
    await openTool(page, 'protect');
    await upload(page, [pdf(await makePdf(2))]);
    await page.getByLabel('Open password').fill('secret123');
    await page.getByLabel('Confirm password').fill('secret123');
    await runAndWait(page, 'Protect PDF');
    const protectedFile = await download(page);
    await expect(PDFDocument.load(protectedFile.buffer)).rejects.toBeTruthy();
    const unlocked = await PDFDocument.load(protectedFile.buffer, { password: 'secret123' });
    expect(unlocked.getPageCount()).toBe(2);

    await page.goto('/en/tools/unlock');
    await upload(page, [pdf(protectedFile.buffer)]);
    await page.getByLabel('Current password').fill('secret123');
    await runAndWait(page, 'Remove password');
    const unlockedFile = await download(page);
    expect((await PDFDocument.load(unlockedFile.buffer)).getPageCount()).toBe(2);
  });

  test('edits metadata', async ({ page }) => {
    await openTool(page, 'metadata');
    await upload(page, [pdf(await makePdf(1, { title: 'Original title' }))]);
    await expect(page.getByLabel('Title')).toHaveValue('Original title');
    await page.getByLabel('Title').fill('Updated title');
    await runAndWait(page, 'Save metadata');
    const { buffer } = await download(page);
    expect((await PDFDocument.load(buffer)).getTitle()).toBe('Updated title');
  });

  test('turns images into a PDF', async ({ page }) => {
    await openTool(page, 'jpg-to-pdf');
    await upload(page, [png(makePng(40, 30), 'one.png'), png(makePng(30, 40), 'two.png')]);
    await runAndWait(page, 'Make PDF');
    const { buffer, download: file } = await download(page);
    expect(file.suggestedFilename()).toBe('one-images.pdf');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('turns PDF pages into JPG images', async ({ page }) => {
    await openTool(page, 'pdf-to-jpg');
    await upload(page, [pdf(await makePdf(2))]);
    await runAndWait(page, 'Make JPG images');
    const files = await downloadAll(page);
    expect(files).toHaveLength(2);
    const first = await downloadBuffer(files[0]!);
    expect(first[0]).toBe(0xff);
    expect(first[1]).toBe(0xd8);
    expect(parseJpegSize(first).width).toBeGreaterThan(0);
  });

  test('turns PDF pages into PNG images', async ({ page }) => {
    await openTool(page, 'pdf-to-png');
    await upload(page, [pdf(await makePdf(1))]);
    await page.getByLabel('Resolution').selectOption('72');
    await runAndWait(page, 'Make PNG images');
    const { buffer } = await download(page);
    expect(parsePngSize(buffer)).toEqual({ width: 301, height: 400 });
  });

  test('extracts selectable text', async ({ page }) => {
    await openTool(page, 'pdf-to-text');
    await upload(page, [pdf(await makePdf(1, { text: 'Hello from FilePolish' }))]);
    await runAndWait(page, 'Extract text');
    await expect(page.getByTestId('job-done')).toContainText('Hello from FilePolish');
    const { buffer, download: file } = await download(page);
    expect(file.suggestedFilename()).toBe('source-text.txt');
    expect(buffer.toString('utf8')).toContain('Hello from FilePolish');
  });
});

test('processes files without sending bytes to the network', async ({ page }) => {
  await openTool(page, 'merge');
  const origin = new URL(page.url()).origin;
  const external: string[] = [];
  const bodies: string[] = [];
  page.on('request', (request) => {
    // The donation widget (and its telemetry) is the one allowlisted embed.
    if (request.frame() !== page.mainFrame()) return;
    const url = new URL(request.url());
    if (/(^|\.)supportkori\.com$/.test(url.hostname)) return;
    if (url.origin !== origin) external.push(request.url());
    if (request.postData()) bodies.push(request.url());
  });

  await upload(page, [pdf(await makePdf(2))]);
  await runAndWait(page, 'Merge PDFs');
  await download(page);

  await openTool(page, 'pdf-to-text');
  await upload(page, [pdf(await makePdf(1, { text: 'Local only' }))]);
  await runAndWait(page, 'Extract text');
  await download(page);

  expect(external).toEqual([]);
  expect(bodies).toEqual([]);
});

test('renders the Phase 3 tools in Bengali', async ({ page }) => {
  await page.goto('/bn/tools/merge');
  await page.locator('input[type=file]').first().waitFor({ state: 'attached' });
  await upload(page, [pdf(await makePdf(2))]);
  await runAndWait(page, 'পিডিএফ মার্জ করুন');
  await download(page);

  await page.goto('/bn/tools/crop-image');
  await page.locator('input[type=file]').first().waitFor({ state: 'attached' });
  await upload(page, [png(makePng(100, 50))]);
  await page.getByLabel('প্রস্থ (পিক্সেল)', { exact: true }).fill('50');
  await page.getByLabel('উচ্চতা (পিক্সেল)', { exact: true }).fill('25');
  await runAndWait(page, 'ছবি ক্রপ করুন');
  const { buffer } = await download(page);
  expect(parsePngSize(buffer)).toEqual({ width: 50, height: 25 });
});

test('lays out the busiest Phase 3 tools at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const cases = [
    { slug: 'merge', files: [pdf(await makePdf(1)), pdf(await makePdf(1))] },
    { slug: 'protect', files: [pdf(await makePdf(1))] },
    { slug: 'page-numbers', files: [pdf(await makePdf(1))] },
    { slug: 'crop-image', files: [png(makePng(100, 50))] },
  ];
  for (const entry of cases) {
    await openTool(page, entry.slug);
    await upload(page, entry.files);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow, entry.slug).toBe(false);
  }
});

test('serves self-hosted PDF.js compatibility assets', async ({ page }) => {
  await openTool(page, 'pdf-to-jpg');
  const origin = new URL(page.url()).origin;
  for (const path of [
    '/pdfjs/standard_fonts/LiberationSans-Regular.ttf',
    '/pdfjs/cmaps/Adobe-Japan1-UCS2.bcmap',
    '/pdfjs/wasm/openjpeg.wasm',
    '/pdfjs/iccs/CGATS001Compat-v2-micro.icc',
  ]) {
    const response = await page.request.get(`${origin}${path}`);
    expect(response.status(), path).toBe(200);
    expect((await response.body()).length, path).toBeGreaterThan(100);
  }
});

test.describe('image tools', () => {
  test('resizes an image with a locked ratio', async ({ page }) => {
    await openTool(page, 'resize-image');
    await upload(page, [png(makePng(100, 50))]);
    await page.getByLabel('Width (px)', { exact: true }).fill('50');
    await expect(page.getByLabel('Height (px)', { exact: true })).toHaveValue('25');
    await runAndWait(page, 'Resize image');
    const { buffer } = await download(page);
    expect(parsePngSize(buffer)).toEqual({ width: 50, height: 25 });
  });

  test('compresses an image to JPG', async ({ page }) => {
    await openTool(page, 'compress-image');
    await upload(page, [png(makePng(100, 50))]);
    await runAndWait(page, 'Compress image');
    const { buffer, download: file } = await download(page);
    expect(file.suggestedFilename()).toBe('source-compressed.jpg');
    expect(parseJpegSize(buffer)).toEqual({ width: 100, height: 50 });
  });

  test('crops an image to an exact rectangle', async ({ page }) => {
    await openTool(page, 'crop-image');
    await upload(page, [png(makePng(100, 50))]);
    await page.getByLabel('X (px)').fill('10');
    await page.getByLabel('Y (px)').fill('5');
    await page.getByLabel('Width (px)').fill('50');
    await page.getByLabel('Height (px)').fill('25');
    await runAndWait(page, 'Crop image');
    const { buffer } = await download(page);
    expect(parsePngSize(buffer)).toEqual({ width: 50, height: 25 });
  });

  test('converts an image to PNG', async ({ page }) => {
    await openTool(page, 'convert-image');
    await upload(page, [png(makePng(100, 50))]);
    await page.getByLabel('Convert to').selectOption('png');
    await runAndWait(page, 'Convert image');
    const { buffer, download: file } = await download(page);
    expect(file.suggestedFilename()).toBe('source-converted.png');
    expect(parsePngSize(buffer)).toEqual({ width: 100, height: 50 });
  });

  test('rotates an image and swaps its dimensions', async ({ page }) => {
    await openTool(page, 'rotate-image');
    await upload(page, [png(makePng(100, 50))]);
    await runAndWait(page, 'Rotate image');
    const { buffer } = await download(page);
    expect(parsePngSize(buffer)).toEqual({ width: 50, height: 100 });
  });
});

const pdfTools: [string, string][] = [
  ['merge', 'Merge PDFs'],
  ['split', 'Split PDF'],
  ['remove-pages', 'Remove pages'],
  ['extract-pages', 'Extract pages'],
  ['organise', 'Save new order'],
  ['compress', 'Compress PDF'],
  ['rotate', 'Rotate PDF'],
  ['page-numbers', 'Add page numbers'],
  ['watermark', 'Add watermark'],
  ['protect', 'Protect PDF'],
  ['unlock', 'Remove password'],
  ['jpg-to-pdf', 'Make PDF'],
  ['pdf-to-jpg', 'Make JPG images'],
  ['pdf-to-png', 'Make PNG images'],
  ['pdf-to-text', 'Extract text'],
  ['metadata', 'Save metadata'],
];

const imageTools = [
  'resize-image',
  'compress-image',
  'crop-image',
  'convert-image',
  'rotate-image',
] as const;

for (const [slug] of pdfTools) {
  test(`${slug} rejects a non-PDF file`, async ({ page }) => {
    await openTool(page, slug);
    await upload(page, [
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a PDF') },
    ]);
    await expect(page.getByTestId('job-error')).toContainText(
      'That file type is not supported here.',
    );
  });
}

for (const slug of imageTools) {
  test(`${slug} rejects a non-image file`, async ({ page }) => {
    await openTool(page, slug);
    await upload(page, [pdf(await makePdf(1))]);
    await expect(page.getByTestId('job-error')).toContainText(
      'That file type is not supported here.',
    );
  });
}

test('cancels a running PDF job and returns to its options', async ({ page }) => {
  await openTool(page, 'compress');
  await upload(page, [pdf(await makePdf(20))]);
  await page.getByRole('radio', { name: /Strong/ }).check();
  await page.getByLabel('Resolution').selectOption('300');
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Compress PDF', exact: true })).toBeVisible();
  await expect(page.getByTestId('job-done')).toHaveCount(0);
});

test.describe('PDF error paths', () => {
  test('rejects an invalid page range', async ({ page }) => {
    await openTool(page, 'split');
    await upload(page, [pdf(await makePdf(2))]);
    await page.getByLabel('Ranges for each output').fill('9-10');
    await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
    await expect(page.locator('p[role="alert"]')).toContainText(
      'Enter page numbers between 1 and 2.',
    );
  });

  test('requires matching passwords', async ({ page }) => {
    await openTool(page, 'protect');
    await upload(page, [pdf(await makePdf(1))]);
    await page.getByLabel('Open password').fill('secret123');
    await page.getByLabel('Confirm password').fill('different');
    await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
    await expect(page.locator('p[role="alert"]')).toContainText('The two passwords do not match.');
  });

  test('reports a wrong unlock password', async ({ page }) => {
    await openTool(page, 'unlock');
    await upload(page, [pdf(await makeProtectedPdf('secret123'))]);
    await page.getByLabel('Current password').fill('wrong-password');
    await page.getByRole('button', { name: 'Remove password', exact: true }).click();
    await expect(page.getByTestId('job-error')).toContainText(
      'That password did not open the PDF.',
    );
  });
});

test.describe('image error paths', () => {
  test('rejects a crop outside the image', async ({ page }) => {
    await openTool(page, 'crop-image');
    await upload(page, [png(makePng(100, 50))]);
    await page.getByLabel('X (px)').fill('90');
    await page.getByRole('button', { name: 'Crop image', exact: true }).click();
    await expect(page.locator('p[role="alert"]')).toContainText(
      'The crop must stay inside the image.',
    );
  });

  test('rejects a resize beyond browser limits', async ({ page }) => {
    await openTool(page, 'resize-image');
    await upload(page, [png(makePng(100, 50))]);
    await page.getByRole('checkbox', { name: /Keep aspect ratio/ }).uncheck();
    await page.getByLabel('Width (px)', { exact: true }).fill('20000');
    await page.getByLabel('Height (px)', { exact: true }).fill('20000');
    await page.getByRole('button', { name: 'Resize image', exact: true }).click();
    await expect(page.locator('p[role="alert"]')).toContainText(
      'That output would be too large for this browser.',
    );
  });
});

async function downloadBuffer(file: import('@playwright/test').Download): Promise<Buffer> {
  const path = await file.path();
  if (!path) throw new Error('The download did not produce a file.');
  const { readFileSync } = await import('node:fs');
  return readFileSync(path);
}
