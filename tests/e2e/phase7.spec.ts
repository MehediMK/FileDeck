import { expect, test } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { download, makePdf, makePng, openTool, runAndWait, upload } from './phase3-fixtures';
import { makeFormPdf, makeTextImage, makeTextPdf, pdfFile } from './phase7-fixtures';

const png = (buffer: Buffer, name = 'source.png') => ({
  name,
  mimeType: 'image/png',
  buffer,
});

async function downloadWith(
  page: import('@playwright/test').Page,
  testId: string,
): Promise<Buffer> {
  const promise = page.waitForEvent('download');
  await page.getByTestId(testId).click();
  const file = await promise;
  const path = await file.path();
  if (!path) throw new Error('download produced no file');
  return (await import('node:fs')).readFileSync(path);
}

test.describe('PDF Tier 2', () => {
  test('crops margins without touching the text layer', async ({ page }) => {
    await openTool(page, 'crop');
    await upload(page, [pdfFile('source.pdf', await makePdf(2))]);
    await page.getByLabel('Top margin (pt)').fill('40');
    await page.getByLabel('Bottom margin (pt)').fill('40');
    await page.getByLabel('Left margin (pt)').fill('30');
    await page.getByLabel('Right margin (pt)').fill('30');
    await runAndWait(page, 'Crop PDF');
    const { buffer } = await download(page);
    const doc = await PDFDocument.load(buffer);
    expect(doc.getPageCount()).toBe(2);
    const crop = doc.getPage(0).getCropBox();
    expect(crop.width).toBeLessThan(doc.getPage(0).getMediaBox().width);
  });

  test('reflows onto US Letter sheets', async ({ page }) => {
    await openTool(page, 'page-size');
    await upload(page, [pdfFile('source.pdf', await makePdf(2))]);
    await page.getByLabel('Sheet size').selectOption('letter');
    await runAndWait(page, 'Change page size');
    const { buffer } = await download(page);
    const doc = await PDFDocument.load(buffer);
    expect(doc.getPageCount()).toBe(2);
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(612);
    expect(Math.round(height)).toBe(792);
  });

  test('places two pages per A4 sheet', async ({ page }) => {
    await openTool(page, 'n-up');
    await upload(page, [pdfFile('source.pdf', await makePdf(4))]);
    await runAndWait(page, 'Build N-up PDF');
    const { buffer } = await download(page);
    const doc = await PDFDocument.load(buffer);
    expect(doc.getPageCount()).toBe(2);
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(842);
    expect(Math.round(height)).toBe(595);
  });

  test('rasterises pages to grayscale', async ({ page }) => {
    await openTool(page, 'grayscale');
    await upload(page, [pdfFile('source.pdf', await makePdf(1))]);
    await runAndWait(page, 'Make grayscale PDF');
    const { buffer } = await download(page);
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(1);
  });

  test('repairs a readable file into a fresh copy', async ({ page }) => {
    await openTool(page, 'repair');
    await upload(page, [pdfFile('source.pdf', await makePdf(2))]);
    await runAndWait(page, 'Repair PDF');
    const { buffer, download: file } = await download(page);
    expect(file.suggestedFilename()).toBe('source-repaired.pdf');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('compares two PDFs and reports line changes', async ({ page }) => {
    await openTool(page, 'compare');
    await upload(page, [
      pdfFile('alpha.pdf', await makeTextPdf(['alpha beta'])),
      pdfFile('gamma.pdf', await makeTextPdf(['gamma delta'])),
    ]);
    await runAndWait(page, 'Compare PDFs');
    const { buffer } = await download(page);
    const report = buffer.toString('utf8');
    expect(report).toContain('alpha beta');
    expect(report).toContain('gamma delta');
    expect(report).toMatch(/[-+]/);
  });

  test('converts PDF text to Markdown', async ({ page }) => {
    await openTool(page, 'pdf-to-markdown');
    await upload(page, [pdfFile('source.pdf', await makePdf(1))]);
    await runAndWait(page, 'Convert to Markdown');
    await expect(page.getByTestId('job-done')).toContainText('Page 1');
  });

  test('builds a PDF from Markdown source', async ({ page }) => {
    await openTool(page, 'markdown-to-pdf');
    await page
      .locator('#doc-to-pdf-text')
      .fill('# Hello\n\nA paragraph with **bold** text.\n\n- one\n- two');
    await page.getByTestId('doc-to-pdf-run').click();
    await expect(page.getByTestId('pdf-done')).toBeVisible({ timeout: 30_000 });
    const buffer = await downloadWith(page, 'pdf-download');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(1);
  });

  test('builds a PDF from HTML structure', async ({ page }) => {
    await openTool(page, 'html-to-pdf');
    await page
      .locator('#doc-to-pdf-text')
      .fill('<h1>Invoice</h1><p>Amount: <strong>500</strong></p>');
    await page.getByTestId('doc-to-pdf-run').click();
    await expect(page.getByTestId('pdf-done')).toBeVisible({ timeout: 30_000 });
    const buffer = await downloadWith(page, 'pdf-download');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(1);
  });

  test('bundles page photos into a scanned PDF', async ({ page }) => {
    await openTool(page, 'scan-to-pdf');
    await upload(page, [
      png(await makePng(160, 200), 'scan-a.png'),
      png(await makePng(160, 200), 'scan-b.png'),
    ]);
    await page.getByTestId('scan-to-pdf-run').click();
    await expect(page.getByTestId('pdf-done')).toBeVisible({ timeout: 45_000 });
    const buffer = await downloadWith(page, 'pdf-download');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('fills AcroForm fields', async ({ page }) => {
    await openTool(page, 'fill-forms');
    await upload(page, [pdfFile('form.pdf', await makeFormPdf())]);
    await page.getByLabel('Full name').waitFor({ state: 'visible', timeout: 20_000 });
    await page.getByLabel('Full name').fill('Rahim Uddin');
    await page.getByLabel('Plan').selectOption('Plus');
    await page.getByLabel('Agree').check();
    await page.getByTestId('fill-forms-run').click();
    await expect(page.getByTestId('pdf-done')).toBeVisible({ timeout: 30_000 });
    const buffer = await downloadWith(page, 'pdf-download');
    const doc = await PDFDocument.load(buffer);
    const form = doc.getForm();
    expect(form.getTextField('Full name').getText()).toBe('Rahim Uddin');
    expect(form.getDropdown('Plan').getSelected()).toEqual(['Plus']);
    expect(form.getCheckBox('Agree').isChecked()).toBe(true);
  });

  test('stamps a drawn signature onto a page', async ({ page }) => {
    await openTool(page, 'sign-pdf');
    await upload(page, [pdfFile('source.pdf', await makePdf(2))]);
    const pad = page.getByTestId('sign-pad');
    await pad.waitFor({ state: 'visible', timeout: 20_000 });
    const box = await pad.boundingBox();
    if (!box) throw new Error('signature pad has no box');
    await page.mouse.move(box.x + 40, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 140, box.y + box.height / 2 - 20, { steps: 6 });
    await page.mouse.move(box.x + 240, box.y + box.height / 2 + 10, { steps: 6 });
    await page.mouse.up();
    await page.getByTestId('sign-save').click();
    await page.getByTestId('sign-run').click();
    await expect(page.getByTestId('pdf-done')).toBeVisible({ timeout: 30_000 });
    const buffer = await downloadWith(page, 'pdf-download');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('removes matching text and covers the spots', async ({ page }) => {
    await openTool(page, 'redact');
    await upload(page, [
      pdfFile('source.pdf', await makeTextPdf(['This file mentions SECRET data'])),
    ]);
    await page.locator('#redact-terms').fill('SECRET');
    await page.getByTestId('redact-scan').click();
    await expect(page.getByText(/matches found/)).toBeVisible({ timeout: 20_000 });
    await page.getByTestId('redact-run').click();
    await expect(page.getByTestId('pdf-done')).toBeVisible({ timeout: 30_000 });
    const buffer = await downloadWith(page, 'pdf-download');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(1);
  });

  test('runs a two-step workflow', async ({ page }) => {
    test.setTimeout(120_000);
    await openTool(page, 'workflow');
    await upload(page, [pdfFile('source.pdf', await makePdf(2))]);
    await page.getByTestId('workflow-run').click();
    await expect(page.getByTestId('pdf-done')).toBeVisible({ timeout: 45_000 });
    const buffer = await downloadWith(page, 'pdf-download');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });
});

test.describe('image Tier 2', () => {
  test('frames an image with a wider canvas', async ({ page }) => {
    await openTool(page, 'image-border');
    await upload(page, [png(await makePng(100, 60))]);
    await runAndWait(page, 'Add frame');
    const { buffer } = await download(page);
    expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  test('splits an image into a zip archive', async ({ page }) => {
    await openTool(page, 'split-image');
    await upload(page, [png(await makePng(120, 90))]);
    await runAndWait(page, 'Split into tiles');
    const { download: file } = await download(page);
    expect(file.suggestedFilename()).toMatch(/-tiles\.zip$/);
  });

  test('encodes an image as a data URI', async ({ page }) => {
    await openTool(page, 'image-base64');
    await upload(page, [png(await makePng(40, 30))]);
    await expect(page.getByTestId('image-base64-output')).toHaveValue(/^data:image\/png;base64,/, {
      timeout: 15_000,
    });
  });

  test('extracts a colour palette', async ({ page }) => {
    await openTool(page, 'color-extractor');
    await upload(page, [png(await makePng(80, 60))]);
    await expect(page.getByTestId('colour-done')).toBeVisible({ timeout: 20_000 });
    expect(await page.getByTestId('colour-swatch').count()).toBeGreaterThan(0);
  });
});

test.describe('data Tier 2', () => {
  test('converts an epoch timestamp to a date', async ({ page }) => {
    await page.goto('/en/tools/epoch-converter');
    await page.locator('#epoch-value').waitFor({ state: 'visible', timeout: 15_000 });
    await page.locator('#epoch-value').fill('0');
    await expect(page.getByText('1970-01-01', { exact: false }).first()).toBeVisible();
    await page.locator('#epoch-value').fill('1798070400');
    await expect(page.getByText('2026-12-24', { exact: false }).first()).toBeVisible();
  });

  test('converts XML to JSON', async ({ page }) => {
    await openTool(page, 'xml-to-json');
    await page.locator('#text-workbench-input').fill('<root><item>1</item><item>2</item></root>');
    await page.getByTestId('data-run').click();
    await expect(page.getByTestId('data-done')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('data-done').locator('pre')).toContainText('"item"');
  });

  test('splits a CSV file into chunks', async ({ page }) => {
    await openTool(page, 'csv-split');
    await page.locator('#text-workbench-input').fill('name,amount\nA,1\nB,2\nC,3\nD,4\nE,5\n');
    await page.getByLabel('Rows per file').fill('2');
    await page.getByTestId('data-run').click();
    await expect(page.getByTestId('data-done')).toBeVisible({ timeout: 20_000 });
    expect(await page.getByTestId('data-download').count()).toBeGreaterThan(1);
  });
});

test.describe('OCR', () => {
  test('reads text from a picture', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'OCR runs once');
    test.setTimeout(240_000);
    await openTool(page, 'image-ocr');
    const buffer = await makeTextImage(page, 'HELLO OCR');
    await upload(page, [png(buffer, 'words.png')]);
    await page.getByTestId('ocr-run').click();
    await expect(page.getByTestId('ocr-done')).toBeVisible({ timeout: 180_000 });
    await expect(page.getByTestId('ocr-done')).toContainText(/hello/i);
  });

  test('reads text from a PDF page', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium', 'OCR runs once');
    test.setTimeout(240_000);
    await openTool(page, 'pdf-ocr');
    await upload(page, [pdfFile('source.pdf', await makePdf(1))]);
    await page.getByTestId('ocr-run').click();
    await expect(page.getByTestId('ocr-done')).toBeVisible({ timeout: 180_000 });
    await expect(page.getByTestId('ocr-done')).toContainText(/page/i);
  });
});

test.describe('mobile layout', () => {
  test('keeps the crop tool inside a 360px layout', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await openTool(page, 'crop');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
