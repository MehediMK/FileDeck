import { expect, test } from '@playwright/test';

test.describe('bilingual shell', () => {
  test('redirects / to /en and renders the English hero', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });

    const response = await page.goto('/');

    await expect(page).toHaveURL(/\/en$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Your files stay on your device.',
    );
    expect(response?.headers()['content-security-policy']).toContain("object-src 'none'");
    expect(consoleErrors).toEqual([]);
  });

  test('renders Bengali copy with a Bengali document language', async ({ page }) => {
    await page.goto('/bn');

    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'আপনার ফাইল আপনার ডিভাইসেই থাকে।',
    );
  });

  test('language toggle keeps the current page', async ({ page }) => {
    await page.goto('/en');
    await page.getByRole('button', { name: 'Change language' }).click();

    await expect(page).toHaveURL(/\/bn$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  });

  test('theme toggle applies dark mode and remembers it', async ({ page }) => {
    await page.goto('/en');
    await page.getByRole('button', { name: 'Change colour theme' }).click();

    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  for (const path of [
    '/en',
    '/en/tools',
    '/en/tools/word-count',
    '/en/faq',
    '/en/contact',
    '/en/privacy',
    '/bn',
  ]) {
    test(`lays out ${path} at 360px without horizontal scrolling`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(path);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }

  test('health endpoint responds without a locale prefix', async ({ request }) => {
    const response = await request.get('/api/health');
    expect(response.ok()).toBeTruthy();
    await expect(response.json()).resolves.toMatchObject({ status: 'ok', service: 'filepolish' });
  });
});
