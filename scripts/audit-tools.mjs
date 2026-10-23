/**
 * Visual/UX audit for every ready tool page. Not part of the test suite: run it
 * manually with a production server and inspect the JSON/Markdown output.
 *
 *   npm run build && npm run start -- -p 4350
 *   node scripts/audit-tools.mjs
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const axeSource = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4350';
const OUT = process.env.AUDIT_OUT ?? '/tmp/opencode/tool-audit.json';
const SHOTS = '/tmp/opencode/audit-shots';

await mkdir(SHOTS, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
let consoleErrors = [];

page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 200));
});

await page.goto(`${BASE}/en/tools`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('h1');
const slugs = await page.$$eval('a[href^="/en/tools/"]', (links) => [
  ...new Set(
    links
      .map((link) => new URL(link.href).pathname)
      .filter((path) => /^\/en\/tools\/[^/]+$/.test(path))
      .map((path) => path.split('/').pop()),
  ),
]);

async function measure(path, width, withAxe, screenshot) {
  await page.setViewportSize({ width, height: width < 600 ? 800 : 900 });
  consoleErrors = [];
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1');
  await page
    .waitForFunction(() => !document.body.innerText.includes('Getting the tool ready'), null, {
      timeout: 12_000,
    })
    .catch(() => {});
  await page.waitForTimeout(350);

  const metrics = await page.evaluate(() => {
    const viewport = window.innerWidth;
    const wide = [...document.querySelectorAll('body *')]
      .filter((element) => {
        const style = getComputedStyle(element);
        if (style.position === 'fixed' || style.display === 'none') return false;
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.right > viewport + 2;
      })
      .slice(0, 6)
      .map((element) => {
        const box = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          className: (element.className?.toString() ?? '').slice(0, 90),
          right: Math.round(box.right),
          width: Math.round(box.width),
        };
      });

    const smallTargets = [...document.querySelectorAll('button, input, select, textarea')]
      .filter((element) => {
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        if (element.closest('[aria-hidden="true"]')) return false;
        if (element instanceof HTMLInputElement && element.type === 'file') return false;
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && (box.width < 44 || box.height < 44);
      })
      .slice(0, 10)
      .map((element) => {
        const box = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          type: element.getAttribute('type') ?? '',
          name: (
            element.innerText ||
            element.getAttribute('aria-label') ||
            element.getAttribute('name') ||
            ''
          )
            .trim()
            .slice(0, 48),
          width: Math.round(box.width),
          height: Math.round(box.height),
        };
      });

    const main = document.querySelector('main > div');
    const mainBox = main?.getBoundingClientRect();
    return {
      viewport,
      scrollWidth: document.documentElement.scrollWidth,
      overflow: document.documentElement.scrollWidth > viewport + 1,
      mainWidth: mainBox ? Math.round(mainBox.width) : 0,
      wide,
      smallTargets,
    };
  });

  let axe = [];
  if (withAxe) {
    await page.addScriptTag({ content: axeSource });
    axe = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
        },
      });
      return result.violations
        .filter((violation) => ['serious', 'critical'].includes(violation.impact))
        .map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          nodes: violation.nodes.length,
          targets: violation.nodes.slice(0, 3).map((node) => node.target.join(' ')),
        }));
    });
  }

  const hasIssue =
    metrics.overflow ||
    metrics.smallTargets.length > 0 ||
    axe.length > 0 ||
    consoleErrors.length > 0;
  if (screenshot && hasIssue) {
    await page.screenshot({
      path: `${SHOTS}/${path.split('/').pop()}-${width}.png`,
      fullPage: true,
    });
  }

  return { ...metrics, axe, consoleErrors };
}

const only = (process.env.AUDIT_ONLY ?? '')
  .split(',')
  .map((slug) => slug.trim())
  .filter(Boolean);
const targets = only.length ? slugs.filter((slug) => only.includes(slug)) : slugs;

const results = [];
let index = 0;
for (const slug of targets) {
  index += 1;
  const desktop = await measure(`/en/tools/${slug}`, 1440, true, false);
  const mobile = await measure(`/en/tools/${slug}`, 360, true, true);
  const bengali = await measure(`/bn/tools/${slug}`, 360, false, false);
  results.push({ slug, desktop, mobile, bengali });
  if (index % 10 === 0 || index === slugs.length) {
    process.stdout.write(`audited ${index}/${targets.length}\n`);
  }
}

await browser.close();
await writeFile(
  OUT,
  JSON.stringify({ generatedAt: new Date().toISOString(), base: BASE, results }, null, 2),
);

const summary = {
  tools: results.length,
  desktopOverflow: results.filter((r) => r.desktop.overflow).map((r) => r.slug),
  mobileOverflow: results.filter((r) => r.mobile.overflow).map((r) => r.slug),
  bengaliOverflow: results.filter((r) => r.bengali.overflow).map((r) => r.slug),
  axeDesktop: results
    .filter((r) => r.desktop.axe.length)
    .map((r) => ({ slug: r.slug, violations: r.desktop.axe })),
  axeMobile: results
    .filter((r) => r.mobile.axe.length)
    .map((r) => ({ slug: r.slug, violations: r.mobile.axe })),
  smallTargetTools: results
    .filter((r) => r.mobile.smallTargets.length)
    .map((r) => ({ slug: r.slug, examples: r.mobile.smallTargets })),
  consoleErrorTools: results
    .filter((r) => r.mobile.consoleErrors.length || r.desktop.consoleErrors.length)
    .map((r) => ({
      slug: r.slug,
      desktop: r.desktop.consoleErrors,
      mobile: r.mobile.consoleErrors,
    })),
  mainWidths: [...new Set(results.map((r) => r.desktop.mainWidth))],
};
process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
