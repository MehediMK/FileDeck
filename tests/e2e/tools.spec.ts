import { expect, test } from '@playwright/test';

test.describe('tool catalogue', () => {
  test('lists every group and filters by a shareable group URL', async ({ page }) => {
    await page.goto('/en/tools');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every tool, one calm deck');
    await expect(page.getByRole('tab', { name: /^All/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('tool-card-word-count')).toBeVisible();
    await expect(page.getByTestId('tool-card-merge')).toBeVisible();

    await page.getByRole('tab', { name: /^Image/ }).click();
    await expect(page).toHaveURL(/group=image/);
    await expect(page.getByTestId('tool-card-compress-image')).toBeVisible();
    await expect(page.getByTestId('tool-card-word-count')).toHaveCount(0);
  });

  test('opens on the group in a deep link', async ({ page }) => {
    await page.goto('/en/tools?group=write');

    await expect(page.getByRole('tab', { name: /^Writing/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByTestId('tool-card-paragraph-writer')).toBeVisible();
    await expect(page.getByTestId('tool-card-word-count')).toHaveCount(0);
  });

  test('filters as you type and can clear the search', async ({ page }) => {
    await page.goto('/en/tools');
    await page.getByLabel('Search the catalogue').fill('word');

    await expect(page.getByTestId('tool-card-word-count')).toBeVisible();
    await expect(page.getByTestId('tool-card-merge')).toHaveCount(0);

    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.getByTestId('tool-card-merge')).toBeVisible();
  });
});

test.describe('header search', () => {
  test('opens with /, finds a tool and navigates with Enter', async ({ page }) => {
    await page.goto('/en');
    await page.keyboard.press('/');

    const dialog = page.getByRole('dialog', { name: 'Search' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox', { name: 'Search' }).fill('word count');
    await expect(dialog.getByRole('option', { name: /Word count/ })).toBeVisible();

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/en\/tools\/word-count$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Word count');
  });

  test('does not open while typing in a text field', async ({ page }) => {
    await page.goto('/en/contact');
    const field = page.getByLabel('Your name');
    await field.click();
    await field.press('/');

    await expect(page.getByRole('dialog', { name: 'Search' })).toHaveCount(0);
  });
});

test.describe('word count tool', () => {
  test('counts pasted text, shows progress and downloads a report', async ({ page }) => {
    await page.goto('/en/tools/word-count');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Word count');

    const leaked: string[] = [];
    page.on('request', (request) => {
      const url = request.url();
      if (
        request.method() === 'POST' ||
        url.includes('One%20two') ||
        url.includes('One two') ||
        url.includes('Four%20five')
      ) {
        leaked.push(`${request.method()} ${url}`);
      }
    });

    await page.getByLabel('Paste text').fill('One two three. Four five.');
    await page.getByRole('button', { name: 'Use this text' }).click();
    await expect(page.getByRole('button', { name: 'Analyse text' })).toBeVisible();
    await expect(page.getByText('Live preview')).toBeVisible();

    await page.getByRole('button', { name: 'Analyse text' }).click();
    await expect(page.getByRole('status')).toContainText('Counting on this device');
    await expect(page.getByTestId('word-count-done')).toBeVisible();
    await expect(page.getByTestId('stat-words')).toContainText('5');
    await expect(page.getByTestId('stat-sentences')).toContainText('2');
    expect(leaked).toEqual([]);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download report' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/word-count\.txt$/);

    await page.getByRole('button', { name: 'Start over' }).click();
    await expect(page.getByText('Drop a text file here')).toBeVisible();
  });

  test('cancels a running count and returns to the options', async ({ page }) => {
    await page.goto('/en/tools/word-count');
    await page.getByLabel('Paste text').fill('word '.repeat(20_000));
    await page.getByRole('button', { name: 'Use this text' }).click();
    await page.getByRole('button', { name: 'Analyse text' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();

    await expect(page.getByRole('button', { name: 'Analyse text' })).toBeVisible();
  });

  test('reads a text file and counts it in the worker', async ({ page }) => {
    await page.goto('/en/tools/word-count');
    await page.locator('input[type=file]').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Alpha beta.\n\nGamma delta.'),
    });

    await expect(page.getByText('notes.txt')).toBeVisible();
    await page.getByRole('button', { name: 'Analyse text' }).click();
    await expect(page.getByTestId('word-count-done')).toBeVisible();
    await expect(page.getByTestId('stat-words')).toContainText('4');
    await expect(page.getByTestId('stat-paragraphs')).toContainText('2');
  });

  test('rejects a non-text file with a plain-language error', async ({ page }) => {
    await page.goto('/en/tools/word-count');
    await page.locator('input[type=file]').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not really a png'),
    });

    await expect(page.getByTestId('word-count-error')).toContainText('not text');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Drop a text file here')).toBeVisible();
  });

  test('renders the Bengali tool page and interface', async ({ page }) => {
    await page.goto('/bn/tools/word-count');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('শব্দ গণনা');
    await expect(page.getByText('এখানে একটি টেক্সট ফাইল ফেলুন')).toBeVisible();
    await expect(page.getByText('আপনার লেখা এই ডিভাইস ছাড়ে না।')).toBeVisible();
  });
});

test.describe('home tool discovery', () => {
  test('shows registry counts and filters popular tools', async ({ page }) => {
    await page.goto('/en');

    await expect(page.getByText('19 tools', { exact: true })).toBeVisible();
    await expect(page.locator('a[href="/en/tools?group=pdf"]')).toBeVisible();
    await expect(page.getByTestId('tool-card-word-count')).toBeVisible();

    const popular = page.locator('#popular-tools');
    await popular.getByRole('button', { name: 'Image', exact: true }).click();
    await expect(popular.getByTestId('tool-card-compress-image')).toBeVisible();
    await expect(popular.getByTestId('tool-card-word-count')).toHaveCount(0);

    await popular.getByRole('button', { name: 'All', exact: true }).click();
    await expect(popular.getByTestId('tool-card-word-count')).toBeVisible();
  });
});
