import { expect, test } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { download, makePdf, openTool, runAndWait, upload } from './phase3-fixtures';
import { makeEditorPdf, waitForEditor } from './phase4-fixtures';

test.describe('Bengali PDF output', () => {
  test('watermarks a PDF with Bengali text', async ({ page }) => {
    await openTool(page, 'watermark');
    await upload(page, [
      { name: 'source.pdf', mimeType: 'application/pdf', buffer: await makePdf(2) },
    ]);

    await page.getByLabel('Watermark text').fill('বাংলা যুক্তাক্ষর');
    await runAndWait(page, 'Add watermark');
    const { buffer, download: file } = await download(page);

    expect(file.suggestedFilename()).toBe('source-watermarked.pdf');
    expect((await PDFDocument.load(buffer)).getPageCount()).toBe(2);
  });

  test('rejects symbols the PDF fonts cannot draw', async ({ page }) => {
    await openTool(page, 'watermark');
    await upload(page, [
      { name: 'source.pdf', mimeType: 'application/pdf', buffer: await makePdf(1) },
    ]);

    await page.getByLabel('Watermark text').fill('Hello 👋');
    await page.getByRole('button', { name: 'Add watermark' }).click();
    await expect(page.getByTestId('job-error')).toContainText('Use Latin or Bengali text');
  });

  test('adds shaped Bengali text in the PDF editor', async ({ page }) => {
    await openTool(page, 'edit-pdf');
    await upload(page, [
      { name: 'editable.pdf', mimeType: 'application/pdf', buffer: await makeEditorPdf() },
    ]);
    await waitForEditor(page);

    const canvas = page.getByRole('application', { name: 'PDF page editor' });
    await page.getByTestId('editor-tool-text').click();
    await canvas.click({ position: { x: 80, y: 300 } });
    await page.locator('aside textarea').first().fill('বাংলা যুক্তাক্ষর');
    await expect(page.getByTestId('editor-export')).toBeEnabled();
    await page.getByTestId('editor-export').click();

    await expect(page.getByTestId('editor-done')).toBeVisible({ timeout: 30_000 });
    const promise = page.waitForEvent('download');
    await page.getByTestId('editor-download').click();
    const file = await promise;
    const path = await file.path();
    expect(path).not.toBeNull();
    const output = await PDFDocument.load((await import('node:fs')).readFileSync(path as string));
    expect(output.getPageCount()).toBe(2);
  });

  test('shows Bengali contact copy and a working form', async ({ page }) => {
    await page.goto('/bn/contact');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('কী সমস্যা হয়েছে, জানান');
    await expect(page.getByRole('button', { name: 'বার্তা পাঠান' })).toBeVisible();
  });

  test('keeps Bengali PDF pages inside a 360px layout', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await openTool(page, 'watermark');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
