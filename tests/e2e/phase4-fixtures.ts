import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';

export async function makeEditorPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage([420, 520]);
  first.drawText('Original first line', { x: 40, y: 440, size: 18, font });
  const second = doc.addPage([420, 520]);
  second.drawText('Untouched second page', { x: 40, y: 440, size: 18, font });
  return Buffer.from(await doc.save());
}

export async function gotoTool(page: Page, slug: string): Promise<void> {
  await page.goto(`/en/tools/${slug}`);
}

export async function openTextWorkbench(page: Page, slug: string): Promise<void> {
  await gotoTool(page, slug);
  await page.locator('#text-workbench-input').waitFor({ state: 'visible', timeout: 15_000 });
}

export async function runTextTool(page: Page): Promise<void> {
  await page.getByTestId('data-run').click();
  await page
    .locator('[data-testid="data-done"], [data-testid="data-error"]')
    .first()
    .waitFor({ state: 'visible', timeout: 20_000 });
}

export async function textOutput(page: Page): Promise<string> {
  return (await page.getByTestId('data-done').locator('pre').textContent()) ?? '';
}

export async function waitForEditor(page: Page): Promise<void> {
  await page.getByRole('application', { name: 'PDF page editor' }).waitFor({ state: 'visible' });
  const canvas = page.locator('canvas').first();
  await canvas.waitFor({ state: 'visible' });
  await canvas.evaluate(
    (element) =>
      new Promise<void>((resolve) => {
        const check = () => {
          if ((element as HTMLCanvasElement).width > 100) resolve();
          else window.setTimeout(check, 50);
        };
        check();
      }),
  );
}
