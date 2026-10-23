import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';

const PDF_MIME = 'application/pdf';

/** A PDF containing the given lines of text (Helvetica), one page per paragraph. */
export async function makeTextPdf(lines: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const line of lines) {
    const page = doc.addPage([420, 520]);
    page.drawText(line, { x: 40, y: 440, size: 16, font });
  }
  return Buffer.from(await doc.save());
}

/** A one-page AcroForm with a text field, a checkbox and a dropdown. */
export async function makeFormPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([420, 560]);
  page.drawText('Membership form', { x: 40, y: 520, size: 18, font });

  const form = doc.getForm();
  const name = form.createTextField('Full name');
  name.addToPage(page, { x: 40, y: 460, width: 300, height: 26 });
  const agree = form.createCheckBox('Agree');
  agree.addToPage(page, { x: 40, y: 420, width: 18, height: 18 });
  const plan = form.createDropdown('Plan');
  plan.addOptions(['Basic', 'Plus', 'Max']);
  plan.addToPage(page, { x: 40, y: 370, width: 180, height: 26 });

  return Buffer.from(await doc.save());
}

/** Rasterises text into a clean PNG data URL using the browser canvas. */
export async function makeTextImage(page: Page, text: string): Promise<Buffer> {
  const dataUrl = await page.evaluate((label) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 240;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2d context');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000000';
    context.font = 'bold 120px Arial, sans-serif';
    context.textBaseline = 'middle';
    context.fillText(label, 40, canvas.height / 2);
    return canvas.toDataURL('image/png');
  }, text);
  return Buffer.from(dataUrl.split(',')[1] ?? '', 'base64');
}

export const pdfFile = (name: string, buffer: Buffer) => ({
  name,
  mimeType: PDF_MIME,
  buffer,
});
