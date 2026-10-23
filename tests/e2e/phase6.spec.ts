import { expect, test, type Page } from '@playwright/test';
import { makePdf, openTool } from './phase3-fixtures';

const WRITE = 'AI writing tools';
const PDF_WORK = 'AI PDF work';

const SSE = [
  'event: delta\ndata: {"text":"Rainy mornings"}\n\n',
  'event: delta\ndata: {"text":" call for tea."}\n\n',
  'event: done\ndata: {}\n\n',
].join('');

async function interceptAi(
  page: Page,
  responseOverrides: { status?: number; body?: string } = {},
): Promise<{ bodies: Record<string, unknown>[] }> {
  const bodies: Record<string, unknown>[] = [];
  await page.route('**/api/ai', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown> | null;
    if (body) bodies.push(body);
    await route.fulfill({
      status: responseOverrides.status ?? 200,
      contentType:
        responseOverrides.status === undefined ? 'text/event-stream' : 'application/json',
      body: responseOverrides.body ?? SSE,
    });
  });
  return { bodies };
}

async function acceptConsent(page: Page): Promise<void> {
  await page.getByTestId('ai-consent').waitFor({ state: 'visible', timeout: 10_000 });
  await page
    .getByRole('button', { name: /send my text|আমার লেখা পাঠান/i })
    .first()
    .click();
}

test.describe(PDF_WORK, () => {
  test('summarises locally extracted PDF text and does not upload the PDF', async ({ page }) => {
    await openTool(page, 'pdf-summarise');
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'meeting.pdf',
        mimeType: 'application/pdf',
        buffer: await makePdf(2, {
          text: 'The committee agreed to review the FilePolish phase plan.',
        }),
      });

    await expect(page.getByText('meeting.pdf')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('2 pages selected')).toBeVisible();

    const calls = await interceptAi(page);
    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await acceptConsent(page);

    await expect(page.getByTestId('ai-consent')).toBeHidden();

    await expect(page.getByTestId('ai-done')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('ai-output')).toHaveText('Rainy mornings call for tea.');

    const body = calls.bodies[0] ?? {};
    expect(body).toMatchObject({
      slug: 'pdf-summarise',
      consent: true,
      tone: 'neutral',
      length: 'medium',
      language: 'en',
    });
    expect(String(body.text)).toContain('committee agreed');
    expect(JSON.stringify(body)).not.toContain('%PDF-1.7');
  });

  test('translates locally extracted PDF text', async ({ page }) => {
    await page.goto('/bn/tools/pdf-translate');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('পিডিএফ অনুবাদ');
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'report.pdf',
        mimeType: 'application/pdf',
        buffer: await makePdf(1, { text: 'FilePolish runs files on the device.' }),
      });

    await expect(page.getByText('report.pdf')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByLabel('যে ভাষায় অনুবাদ হবে')).toBeVisible();

    const calls = await interceptAi(page);
    await page.getByLabel('যে ভাষায় অনুবাদ হবে').selectOption('bn');
    await page.getByRole('button', { name: 'এআই দিয়ে তৈরি করুন' }).click();
    await acceptConsent(page);

    await expect(page.getByTestId('ai-consent')).toBeHidden();

    await expect(page.getByTestId('ai-done')).toBeVisible({ timeout: 30_000 });

    expect(calls.bodies[0]).toMatchObject({
      slug: 'pdf-translate',
      consent: true,
      tone: 'neutral',
      targetLanguage: 'bn',
      text: expect.stringContaining('FilePolish runs files on the device.'),
    });
  });

  test('reports a PDF with no selectable text', async ({ page }) => {
    await openTool(page, 'pdf-summarise');
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'empty.pdf',
        mimeType: 'application/pdf',
        buffer: await makePdf(1, { text: '' }),
      });
    await expect(page.getByText('empty.pdf')).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await acceptConsent(page);

    await expect(page.getByTestId('ai-consent')).toBeHidden();

    await expect(page.getByTestId('ai-error')).toContainText('No selectable text', {
      timeout: 30_000,
    });
  });

  test('rejects a PDF with too many selected pages', async ({ page }) => {
    await openTool(page, 'pdf-summarise');
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'two.pdf',
        mimeType: 'application/pdf',
        buffer: await makePdf(2, { text: 'Small text.' }),
      });
    await expect(page.getByText('two.pdf')).toBeVisible({ timeout: 20_000 });

    await page
      .getByLabel('Pages to read')
      .fill(
        '1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2,1-2',
      );

    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await acceptConsent(page);
    await expect(page.getByTestId('ai-error')).toBeVisible({ timeout: 30_000 });
  });

  test('rejects a PDF with no selected pages', async ({ page }) => {
    await openTool(page, 'pdf-summarise');
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'two.pdf',
        mimeType: 'application/pdf',
        buffer: await makePdf(2, { text: 'Small text.' }),
      });
    await expect(page.getByText('two.pdf')).toBeVisible({ timeout: 20_000 });

    await page.getByLabel('Pages to read').fill('0');
    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await acceptConsent(page);
    await expect(page.getByTestId('ai-error')).toBeVisible({ timeout: 30_000 });
  });
});

test.describe(WRITE, () => {
  test('shows the consent notice and then fails a rate-limited run', async ({ page }) => {
    await page.goto('/en/tools/paragraph-writer');
    await page.locator('textarea').first().waitFor({ state: 'attached', timeout: 20_000 });

    await interceptAi(page, { status: 429, body: '{"error":"rateLimited"}' });
    await page.locator('textarea').first().fill('Short but useful');
    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await page.getByTestId('ai-consent').waitFor({ state: 'visible', timeout: 10_000 });
    await expect(page.getByText('Your text will leave this device')).toBeVisible();
    await acceptConsent(page);

    await expect(page.getByTestId('ai-consent')).toBeHidden();

    await expect(page.getByTestId('ai-error')).toContainText('short time', { timeout: 20_000 });
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.locator('textarea').first().fill('One more attempt');
    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await expect(page.getByTestId('ai-error')).toContainText('short time', { timeout: 20_000 });
  });

  test('streams a paragraph draft after explicit consent', async ({ page }) => {
    await page.goto('/en/tools/paragraph-writer');
    await page.locator('textarea').first().waitFor({ state: 'attached', timeout: 20_000 });

    const calls = await interceptAi(page);
    await page.locator('textarea').first().fill('Rainy mornings and strong tea');
    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await acceptConsent(page);

    await expect(page.getByTestId('ai-consent')).toBeHidden();

    await expect(page.getByTestId('ai-done')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('ai-output')).toHaveText('Rainy mornings call for tea.');

    expect(calls.bodies).toHaveLength(1);
    expect(calls.bodies[0]).toMatchObject({
      slug: 'paragraph-writer',
      consent: true,
      text: 'Rainy mornings and strong tea',
      tone: 'neutral',
      length: 'medium',
      language: 'en',
    });

    await page.getByRole('button', { name: 'Copy text' }).click();
    await page.getByRole('button', { name: 'Start over' }).click();
    await expect(page.getByLabel('What should the AI work with?')).toBeVisible();
  });

  test('sends only the textarea text during a writing job', async ({ page }) => {
    await page.goto('/en/tools/paragraph-writer');
    await page.locator('textarea').first().waitFor({ state: 'attached', timeout: 20_000 });

    const calls = await interceptAi(page);
    await page.locator('textarea').first().fill('Rainy mornings and strong tea');
    await page.getByRole('button', { name: 'Generate with AI' }).click();
    await acceptConsent(page);

    await expect(page.getByTestId('ai-consent')).toBeHidden();
    await expect(page.getByTestId('ai-done')).toBeVisible({ timeout: 20_000 });

    expect(calls.bodies).toHaveLength(1);
    expect(calls.bodies[0]).toMatchObject({
      slug: 'paragraph-writer',
      consent: true,
      text: 'Rainy mornings and strong tea',
    });
  });

  test('marks the shared AI client as AI-generated content', async ({ page }) => {
    await page.goto('/en/tools/paragraph-writer');
    await page.locator('textarea').first().waitFor({ state: 'attached', timeout: 20_000 });

    await expect(
      page.getByText('This tool sends the text you enter to an AI provider'),
    ).toBeVisible();
    await expect(page.getByText('AI generated')).toHaveCount(0);
  });
});
