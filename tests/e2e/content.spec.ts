import { expect, test } from '@playwright/test';

const contentPages = [
  ['/en/features', 'Small tools, serious privacy'],
  ['/en/faq', 'Frequently asked questions'],
  ['/en/security', 'Security and privacy'],
  ['/en/about', 'A quiet toolkit, built in the open'],
  ['/en/contact', 'Tell us what broke'],
  ['/en/privacy', 'Privacy policy'],
  ['/en/terms', 'Terms of use'],
  ['/en/cookies', 'Cookies and local storage'],
  ['/en/donation', 'Keep the deck free'],
] as const;

test.describe('static content pages', () => {
  for (const [path, heading] of contentPages) {
    test(`${path} renders without console errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });

      const response = await page.goto(path);

      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      expect(errors).toEqual([]);
    });
  }

  test('Bengali content page is translated and tagged', async ({ page }) => {
    await page.goto('/bn/faq');

    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('সাধারণ প্রশ্ন');
  });

  test('language toggle keeps the current content page', async ({ page }) => {
    await page.goto('/en/features');
    await page.getByRole('button', { name: 'Change language' }).click();

    await expect(page).toHaveURL(/\/bn\/features$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('ছোট টুল, গুরুতর গোপনীয়তা');
  });

  test('language toggle keeps the section hash', async ({ page }) => {
    await page.goto('/en#tool-groups');
    await page.getByRole('button', { name: 'Change language' }).click();

    await expect(page).toHaveURL(/\/bn#tool-groups$/);
    await expect(page.locator('#tool-groups')).toBeVisible();
  });

  test('Tools navigation opens the catalogue', async ({ page }) => {
    await page.goto('/en/features');

    if ((page.viewportSize()?.width ?? 0) < 768) {
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.locator('#mobile-nav').getByRole('link', { name: 'Tools' }).click();
    } else {
      await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'Tools' })
        .click();
    }

    await expect(page).toHaveURL(/\/en\/tools$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every tool, one calm deck');
  });

  test('home exposes the main sections', async ({ page }) => {
    await page.goto('/en');

    await expect(
      page.getByRole('heading', { name: 'Four groups, one calm workspace' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Choose, run, download' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Made for real deadlines' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What is FilePolish?' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Questions people ask' })).toBeVisible();
  });

  test('FAQ answers expand from the summary', async ({ page }) => {
    await page.goto('/en/faq');

    const question = page.getByText('Are my files uploaded to a server?');
    await question.click();
    await expect(
      page.getByText('No. PDF, image, file and data tools run in your browser.', { exact: false }),
    ).toBeVisible();
  });

  test('legal pages carry a draft warning', async ({ page }) => {
    await page.goto('/bn/privacy');

    await expect(page.getByText('খসড়া — প্রকাশের আগে আইনজীবীর সাথে যাচাই করুন।')).toBeVisible();
  });

  test('contact form validates before sending', async ({ page }) => {
    await page.goto('/en/contact');

    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.locator('form').getByRole('alert')).toHaveText('Please fill in this field.');
  });

  test('contact form posts to the API and confirms delivery', async ({ page }) => {
    let payload: Record<string, unknown> | null = null;
    await page.route('**/api/contact', async (route) => {
      payload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.goto('/en/contact');
    await page.getByLabel('Your name').fill('Mehedi');
    await page.getByLabel('Your email').fill('mehedi@example.com');
    await page.getByLabel('Subject').fill('A question');
    await page.getByLabel('Message').fill('The merge tool worked well.');
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.getByTestId('contact-sent')).toContainText('Message sent');
    expect(payload).toMatchObject({
      name: 'Mehedi',
      email: 'mehedi@example.com',
      subject: 'A question',
      message: 'The merge tool worked well.',
    });
  });

  test('contact form shows a rate-limit error', async ({ page }) => {
    await page.route('**/api/contact', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'rateLimited' }),
      });
    });

    await page.goto('/en/contact');
    await page.getByLabel('Your name').fill('Mehedi');
    await page.getByLabel('Your email').fill('mehedi@example.com');
    await page.getByLabel('Message').fill('A message');
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.locator('form').getByRole('alert')).toContainText('Too many messages');
  });

  test('contact page reveals that Resend delivers messages', async ({ page }) => {
    await page.goto('/en/contact');
    await expect(page.getByText('through Resend', { exact: false })).toBeVisible();
  });

  test('mobile menu navigates at 360px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/en');

    await page.getByRole('button', { name: 'Open menu' }).click();
    const menu = page.locator('#mobile-nav');
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'FAQ' }).click();

    await expect(page).toHaveURL(/\/en\/faq$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Frequently asked questions');
  });
});
