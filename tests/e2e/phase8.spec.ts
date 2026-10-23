import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openTool, upload, makePng } from './phase3-fixtures';
import { makeTextPdf, pdfFile } from './phase7-fixtures';

const SITE = 'https://www.filepolish.coderabd.site';
const SUPPORT_HOST = /(^|\.)supportkori\.com$/;

async function assertNoSeriousA11yViolations(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(
    serious.map((violation) => `${violation.id} (${violation.nodes.length} nodes)`),
    JSON.stringify(serious, null, 2),
  ).toEqual([]);
}

test.describe('SEO and discovery', () => {
  test('home and tool pages expose canonical, hreflang and social cards', async ({ page }) => {
    await page.goto('/en');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/en$/);
    await expect(page.locator('link[rel="alternate"][hreflang="bn"]')).toHaveAttribute(
      'href',
      /\/bn$/,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /og-en\.png/,
    );
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      'content',
      /og-en\.png/,
    );

    await page.goto('/bn/tools/crop');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /\/bn\/tools\/crop$/,
    );
    await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
      'href',
      /\/en\/tools\/crop$/,
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /og-bn\.png/,
    );
    await expect(page).toHaveTitle(/ক্রপ/);
  });

  test('structured data describes the app, the FAQ and each tool', async ({ page }) => {
    await page.goto('/en');
    const home = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}',
    );
    const types = home['@graph'].map((entry: { '@type': string }) => entry['@type']);
    expect(types).toEqual(expect.arrayContaining(['WebSite', 'SoftwareApplication']));

    await page.goto('/en/faq');
    const faq = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}',
    );
    expect(faq['@type']).toBe('FAQPage');
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(9);
    expect(faq.mainEntity[0]).toMatchObject({ '@type': 'Question' });

    await openTool(page, 'merge');
    const tool = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}',
    );
    expect(tool).toMatchObject({
      '@type': 'SoftwareApplication',
      name: 'Merge PDF',
      isAccessibleForFree: true,
    });
  });

  test('sitemap, robots and manifest are generated from the registry', async ({ request }) => {
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain(`${SITE}/en/tools/merge`);
    expect(xml).toContain(`${SITE}/bn/tools/crop`);
    expect(xml).toContain('hreflang="bn"');
    expect(xml.match(/<loc>/g)?.length).toBe(210);

    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(robotsText).toContain('Disallow: /api/');

    const manifest = await request.get('/manifest.webmanifest');
    expect(manifest.status()).toBe(200);
    const data = await manifest.json();
    expect(data).toMatchObject({
      name: expect.stringContaining('FilePolish'),
      short_name: 'FilePolish',
      start_url: '/en',
      display: 'standalone',
      theme_color: '#0e726f',
    });
    expect(data.icons?.length).toBeGreaterThanOrEqual(3);

    const card = await request.get('/og-en.png');
    expect(card.status()).toBe(200);
    expect(card.headers()['content-type']).toContain('image/png');
    expect((await card.body()).length).toBeGreaterThan(20_000);
  });
});

test.describe('PWA', () => {
  test('registers a root-scoped service worker', async ({ page }) => {
    await page.goto('/en');
    const registration = await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return { scope: ready.scope, script: ready.active?.scriptURL };
    });
    expect(registration.scope).toBe(`${new URL(page.url()).origin}/`);
    expect(registration.script).toContain('/sw.js');
    await expect(page.getByTestId('install-app')).toBeHidden();
  });

  test('reloads a cached tool offline and still runs it', async ({ page, context }) => {
    await openTool(page, 'format-json');
    await page.locator('#text-workbench-input').fill('{"alpha":1}');
    await page.getByTestId('data-run').click();
    await expect(page.getByTestId('data-done')).toBeVisible({ timeout: 20_000 });

    await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, {
      timeout: 15_000,
    });

    // The first visit happens before the worker controls the page, so visit
    // once more online: that is the visit real users replay offline.
    await page.reload();
    await expect(page.locator('#text-workbench-input')).toBeVisible({ timeout: 15_000 });

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#text-workbench-input')).toBeVisible({ timeout: 15_000 });
    await page.locator('#text-workbench-input').fill('{"offline":true}');
    await page.getByTestId('data-run').click();
    await expect(page.getByTestId('data-done')).toBeVisible({ timeout: 15_000 });
    await context.setOffline(false);
  });

  test('falls back to the offline page for an uncached route', async ({ page, context }) => {
    await page.goto('/en');
    await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, {
      timeout: 15_000,
    });

    await context.setOffline(true);
    await page.goto('/en/tools/merge');
    await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible({
      timeout: 15_000,
    });
    await context.setOffline(false);
  });
});

test.describe('performance budgets', () => {
  const scriptBytes = async (page: import('@playwright/test').Page) =>
    page.evaluate(() =>
      (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .filter((entry) => entry.initiatorType === 'script')
        .reduce((total, entry) => total + entry.transferSize, 0),
    );

  test('home ships a small script payload and only the support widget is external', async ({
    page,
  }) => {
    await page.goto('/en');
    // The support iframe keeps its own connection open, so `networkidle` never
    // settles. Wait for the widget to render instead, then measure.
    await page.locator('.sk-widget-btn').waitFor({ state: 'visible', timeout: 15_000 });
    await page.waitForTimeout(500);
    const bytes = await scriptBytes(page);
    expect(bytes, `home script transfer: ${Math.round(bytes / 1024)} KB`).toBeLessThan(350_000);

    const hosts = await page.evaluate(() => [
      ...new Set(
        performance.getEntriesByType('resource').map((entry) => new URL(entry.name).origin),
      ),
    ]);
    const ownOrigin = new URL(page.url()).origin;
    expect(
      hosts.every((host) => host === ownOrigin || SUPPORT_HOST.test(new URL(host).hostname)),
    ).toBe(true);
  });

  test('a tool page keeps its initial payload in budget', async ({ page }) => {
    await openTool(page, 'merge');
    const bytes = await scriptBytes(page);
    expect(bytes, `tool script transfer: ${Math.round(bytes / 1024)} KB`).toBeLessThan(500_000);
  });
});

test.describe('accessibility', () => {
  test('home and catalogue pass WCAG A/AA checks', async ({ page }) => {
    await page.goto('/en');
    await assertNoSeriousA11yViolations(page);
    await page.goto('/en/tools');
    await assertNoSeriousA11yViolations(page);
  });

  test('a tool page and the FAQ pass in both languages', async ({ page }) => {
    await openTool(page, 'merge');
    await assertNoSeriousA11yViolations(page);
    await page.goto('/en/faq');
    await assertNoSeriousA11yViolations(page);
    await page.goto('/bn');
    await assertNoSeriousA11yViolations(page);
  });

  test('the contact page and mobile tool layout pass', async ({ page }) => {
    await page.goto('/en/contact');
    await assertNoSeriousA11yViolations(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await openTool(page, 'crop');
    await assertNoSeriousA11yViolations(page);
  });
});

test.describe('network privacy', () => {
  test('Tier 2 PDF and image work never leaves the device', async ({ page }) => {
    const origin = 'http://127.0.0.1:4310';
    const external: string[] = [];
    const posts: string[] = [];
    page.on('request', (request) => {
      if (request.frame() !== page.mainFrame()) return;
      const url = new URL(request.url());
      if (url.origin !== origin && !SUPPORT_HOST.test(url.hostname)) external.push(request.url());
      if (request.postData()) posts.push(request.url());
    });

    await openTool(page, 'crop');
    await upload(page, [pdfFile('secret.pdf', await makeTextPdf(['private row 1']))]);
    await page.getByRole('button', { name: 'Crop PDF' }).click();
    await expect(page.getByTestId('job-done')).toBeVisible({ timeout: 30_000 });

    await openTool(page, 'image-border');
    await upload(page, [
      { name: 'private.png', mimeType: 'image/png', buffer: await makePng(90, 60) },
    ]);
    await page.getByRole('button', { name: 'Add frame' }).click();
    await expect(page.getByTestId('job-done')).toBeVisible({ timeout: 30_000 });

    expect(external).toEqual([]);
    expect(posts).toEqual([]);
  });

  test('opening an AI tool sends nothing before consent', async ({ page }) => {
    const apiCalls: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) apiCalls.push(request.url());
    });

    await page.goto('/en/tools/rewrite');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(500);
    expect(apiCalls).toEqual([]);
  });
});
