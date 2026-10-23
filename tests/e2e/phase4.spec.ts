import { createHash } from 'node:crypto';
import { unzipSync, zipSync } from 'fflate';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { download, makePng, openTool, runAndWait, upload } from './phase3-fixtures';
import {
  gotoTool,
  makeEditorPdf,
  openTextWorkbench,
  runTextTool,
  textOutput,
  waitForEditor,
} from './phase4-fixtures';

const PNG = () => ({ name: 'image.png', mimeType: 'image/png', buffer: makePng(20, 20) });

test.describe('File and data tools', () => {
  test('generates a SHA-256 hash for text', async ({ page }) => {
    await gotoTool(page, 'hash-generator');
    const run = page.getByRole('button', { name: 'Generate hash', exact: true });
    await expect(run).toBeDisabled();
    await page.locator('textarea').fill('FilePolish');
    await run.click();
    await expect(page.getByTestId('hash-done')).toBeVisible();
    const expected = createHash('sha256').update('FilePolish').digest('hex');
    await expect(page.getByTestId('hash-done').locator('code')).toHaveText(expected);
  });

  test('converts CSV to typed JSON and reports bad CSV', async ({ page }) => {
    await openTextWorkbench(page, 'csv-to-json');
    await page
      .locator('#text-workbench-input')
      .fill('name,age,active\nRahim,29,true\nKarim,34,false');
    await runTextTool(page);
    const rows = JSON.parse(await textOutput(page)) as { name: string; age: number }[];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: 'Rahim', age: 29 });
    expect(typeof rows[0]?.age).toBe('number');

    await page.getByRole('button', { name: 'Start over', exact: true }).click();
    await page.locator('#text-workbench-input').fill('name\n"unclosed');
    await runTextTool(page);
    await expect(page.getByTestId('data-error')).toContainText('CSV is not valid');
  });

  test('converts JSON to CSV and reports invalid JSON', async ({ page }) => {
    await openTextWorkbench(page, 'json-to-csv');
    await page
      .locator('#text-workbench-input')
      .fill('[{"name":"Rahim","age":29},{"name":"Karim","age":34}]');
    await runTextTool(page);
    const csv = await textOutput(page);
    expect(csv).toContain('name,age');
    expect(csv).toContain('Rahim,29');

    await page.getByRole('button', { name: 'Start over', exact: true }).click();
    await page.locator('#text-workbench-input').fill('[{"name":}]');
    await runTextTool(page);
    await expect(page.getByTestId('data-error')).toContainText('line 1');
  });

  test('encodes and decodes Base64 and rejects invalid Base64', async ({ page }) => {
    await openTextWorkbench(page, 'base64');
    await page.locator('#text-workbench-input').fill('Hello');
    await runTextTool(page);
    expect(await textOutput(page)).toBe('SGVsbG8=');

    await page.getByRole('button', { name: 'Start over', exact: true }).click();
    await page.locator('select').first().selectOption('decode');
    await page.locator('#text-workbench-input').fill('SGVsbG8=');
    await runTextTool(page);
    expect(await textOutput(page)).toBe('Hello');

    await page.getByRole('button', { name: 'Start over', exact: true }).click();
    await page.locator('select').first().selectOption('decode');
    await page.locator('#text-workbench-input').fill('%%%');
    await runTextTool(page);
    await expect(page.getByTestId('data-error')).toContainText('Base64 text is not valid');
  });

  test('changes case and guards empty input', async ({ page }) => {
    await openTextWorkbench(page, 'change-case');
    await expect(page.getByTestId('data-run')).toBeDisabled();
    await page.locator('#text-workbench-input').fill('hello world');
    await page.locator('select').first().selectOption('upper');
    await runTextTool(page);
    expect(await textOutput(page)).toBe('HELLO WORLD');
  });

  test('formats JSON and reports a line and column', async ({ page }) => {
    await openTextWorkbench(page, 'format-json');
    await page.locator('#text-workbench-input').fill('{"b":2,"a":1}');
    await runTextTool(page);
    expect(JSON.parse(await textOutput(page))).toEqual({ b: 2, a: 1 });

    await page.getByRole('button', { name: 'Start over', exact: true }).click();
    await page.locator('#text-workbench-input').fill('{"a": }');
    await runTextTool(page);
    await expect(page.getByTestId('data-error')).toContainText('line 1, column');
  });

  test('converts legacy Bijoy text and guards empty input', async ({ page }) => {
    await openTextWorkbench(page, 'bijoy-to-unicode');
    await expect(page.getByTestId('data-run')).toBeDisabled();
    await page.locator('#text-workbench-input').fill('Avgvi †mvbvi evsjv');
    await runTextTool(page);
    expect(await textOutput(page)).toBe('আমার সোনার বাংলা');
  });

  test('creates a ZIP archive and rejects too many files', async ({ page }) => {
    await openTool(page, 'create-zip');
    await upload(page, [
      { name: 'one.txt', mimeType: 'text/plain', buffer: Buffer.from('first') },
      { name: 'two.txt', mimeType: 'text/plain', buffer: Buffer.from('second') },
    ]);
    await runAndWait(page, 'Create ZIP');
    const { buffer } = await download(page);
    const entries = unzipSync(buffer);
    expect(new TextDecoder().decode(entries['one.txt'])).toBe('first');
    expect(new TextDecoder().decode(entries['two.txt'])).toBe('second');

    await page.getByRole('button', { name: 'Start over', exact: true }).click();
    const tooMany = Array.from({ length: 101 }, (_, index) => ({
      name: `file-${index}.txt`,
      mimeType: 'text/plain',
      buffer: Buffer.from('x'),
    }));
    await upload(page, tooMany);
    await expect(page.getByTestId('job-error')).toContainText('Too many files');
  });

  test('extracts a ZIP archive and rejects an invalid archive', async ({ page }) => {
    await openTool(page, 'unzip');
    const archive = Buffer.from(zipSync({ 'hello.txt': new TextEncoder().encode('hello') }));
    await upload(page, [{ name: 'archive.zip', mimeType: 'application/zip', buffer: archive }]);
    await runAndWait(page, 'Extract files');
    const { buffer } = await download(page);
    expect(buffer.toString()).toBe('hello');

    await page.getByRole('button', { name: 'Start over', exact: true }).click();
    await upload(page, [
      { name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip') },
    ]);
    await page.getByRole('button', { name: 'Extract files', exact: true }).click();
    await expect(page.getByTestId('job-error')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('job-error')).toContainText('ZIP archive is not valid');
  });

  test('creates a downloadable QR code and rejects text that is too long', async ({ page }) => {
    await gotoTool(page, 'qr-code');
    const run = page.getByTestId('qr-run');
    await page.locator('textarea').fill('https://example.com');
    await run.click();
    await expect(page.getByTestId('qr-done')).toBeVisible({ timeout: 20_000 });
    const promise = page.waitForEvent('download');
    await page.getByTestId('qr-download').click();
    const downloaded = await promise;
    const path = await downloaded.path();
    expect(path).not.toBeNull();
    const png = readFileSync(path as string);
    expect(png.subarray(1, 4).toString()).toBe('PNG');

    await page.getByRole('button', { name: 'Keep editing', exact: true }).click();
    await page.locator('textarea').fill('আ'.repeat(2000));
    await run.click();
    await expect(page.getByTestId('qr-error')).toBeVisible({ timeout: 20_000 });
  });

  test('generates passwords with each class and explains an empty class set', async ({ page }) => {
    await gotoTool(page, 'password-generator');
    await page.getByTestId('password-generate').click();
    await expect(page.getByTestId('password-done')).toBeVisible();
    const password = (await page.getByTestId('password-done').locator('code').textContent()) ?? '';
    expect(password).toHaveLength(20);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[0-9]/);
    expect(password).toMatch(/[^A-Za-z0-9]/);

    const checkboxes = page.getByRole('checkbox');
    for (let index = 0; index < 4; index += 1) await checkboxes.nth(index).uncheck();
    await page.getByTestId('password-generate').click();
    await expect(page.locator('p[role="alert"]')).toContainText('at least one character set');
  });
});

test.describe('PDF editor', () => {
  test('adds text, undoes and redoes it, then exports a readable PDF', async ({ page }) => {
    await openTool(page, 'edit-pdf');
    await upload(page, [
      { name: 'editable.pdf', mimeType: 'application/pdf', buffer: await makeEditorPdf() },
    ]);
    await waitForEditor(page);

    const canvas = page.getByRole('application', { name: 'PDF page editor' });
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.getByTestId('editor-tool-rect').click();
    await canvas.dragTo(canvas, {
      sourcePosition: { x: 60, y: 120 },
      targetPosition: { x: 180, y: 220 },
    });
    await expect(page.getByTestId('editor-export')).toBeEnabled();
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(page.getByTestId('editor-export')).toBeDisabled();
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await expect(page.getByTestId('editor-export')).toBeEnabled();

    await page.getByTestId('editor-tool-text').click();
    await canvas.click({ position: { x: 80, y: 300 } });
    const inspector = page.locator('aside textarea').first();
    await inspector.fill('Added by Playwright');
    await expect(page.getByTestId('editor-export')).toBeEnabled();

    await page.getByTestId('editor-export').click();
    await expect(page.getByTestId('editor-done')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('editor-done')).toContainText('1 page(s) changed');
    const promise = page.waitForEvent('download');
    await page.getByTestId('editor-download').click();
    const file = await promise;
    expect(file.suggestedFilename()).toBe('editable-edited.pdf');
    const path = await file.path();
    expect(path).not.toBeNull();
    expect(readFileSync(path as string).length).toBeGreaterThan(100);
  });

  test('removes existing PDF text instead of covering it', async ({ page }) => {
    await openTool(page, 'edit-pdf');
    await upload(page, [
      { name: 'editable.pdf', mimeType: 'application/pdf', buffer: await makeEditorPdf() },
    ]);
    await waitForEditor(page);

    const existing = page.locator('[data-existing-text="0"]');
    await existing.waitFor({ state: 'visible' });
    await existing.click();
    await page.getByRole('button', { name: 'Delete text', exact: true }).click();
    await expect(page.getByTestId('editor-export')).toBeEnabled();
    await page.getByTestId('editor-export').click();
    await expect(page.getByTestId('editor-done')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('editor-done')).toContainText('1 existing text item(s) removed');
    const promise = page.waitForEvent('download');
    await page.getByTestId('editor-download').click();
    await promise;
  });

  test('reports a non-PDF upload', async ({ page }) => {
    await openTool(page, 'edit-pdf');
    const fake = { ...PNG(), name: 'fake.pdf', mimeType: 'application/pdf' };
    await upload(page, [fake]);
    await expect(page.getByTestId('editor-error')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('editor-error')).toContainText('not a readable PDF');
  });
});

test('renders the Phase 4 tools in Bengali', async ({ page }) => {
  await page.goto('/bn/tools/csv-to-json');
  await page.locator('#text-workbench-input').fill('নাম,বয়স\nরহিম,২৯');
  await page.getByTestId('data-run').click();
  await expect(page.getByTestId('data-done')).toBeVisible();
  expect(await textOutput(page)).toContain('"নাম"');

  await page.goto('/bn/tools/password-generator');
  await page.getByTestId('password-generate').click();
  await expect(page.getByTestId('password-done')).toBeVisible();
});

test('runs Phase 4 jobs without uploading content', async ({ page }) => {
  await openTextWorkbench(page, 'csv-to-json');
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

  await page.locator('#text-workbench-input').fill('name,age\nRahim,29');
  await runTextTool(page);
  expect(await textOutput(page)).toContain('Rahim');

  await openTool(page, 'edit-pdf');
  await upload(page, [
    { name: 'editable.pdf', mimeType: 'application/pdf', buffer: await makeEditorPdf() },
  ]);
  await waitForEditor(page);
  await page.getByTestId('editor-tool-text').click();
  await page.getByRole('application', { name: 'PDF page editor' }).click({
    position: { x: 80, y: 150 },
  });
  await page.locator('aside textarea').first().fill('Local only');
  await page.getByTestId('editor-export').click();
  await expect(page.getByTestId('editor-done')).toBeVisible({ timeout: 30_000 });

  expect(external).toEqual([]);
  expect(bodies).toEqual([]);
});

test('lays out Phase 4 tools at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await gotoTool(page, 'qr-code');
  await page.locator('textarea').fill('https://example.com');
  await page.getByTestId('qr-run').click();
  await expect(page.getByTestId('qr-done')).toBeVisible({ timeout: 20_000 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);

  await openTool(page, 'edit-pdf');
  await upload(page, [
    { name: 'editable.pdf', mimeType: 'application/pdf', buffer: await makeEditorPdf() },
  ]);
  await waitForEditor(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);
});
