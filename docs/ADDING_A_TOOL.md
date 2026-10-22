# Adding a tool

This process is finalised in Phase 2 with the typed registry. Until then, this is the
contract the implementation must satisfy.

## 1. Add one registry entry

`src/tools/registry.ts` is the only list of tools. The catalogue, search, header menus,
related-tools list, sitemap and tests all read from it.

```ts
{
  slug: 'merge',
  group: 'pdf',
  section: 'Organise',
  name: { en: 'Merge PDF', bn: 'পিডিএফ একত্র করুন' },
  blurb: { en: '...', bn: '...' },
  accepts: ['application/pdf'],
  runsOn: 'browser',
  component: lazy(() => import('./pdf/merge/merge-tool')),
  seo: { title: { en: '...', bn: '...' }, description: { en: '...', bn: '...' } },
  popular: true,
}
```

Registry rules:

- `slug` is unique, URL-safe and never changes after launch.
- `runsOn: 'ai-server'` requires the acknowledgement notice and the shared `/api/ai` route.
- `accepts` uses MIME types plus extensions where browsers are inconsistent.
- Both locales are required. A missing translation fails the registry test.

## 2. Write the pure module first

```
src/tools/<group>/<slug>/
  run.ts          pure: input files + options -> output files
  run.test.ts     Vitest, fixture files in tests/fixtures/
  worker.ts       optional, for work over ~50 ms
  <slug>-tool.tsx thin UI
```

The pure module must not import React, `window`, `document` or `URL.createObjectURL`.
Options are a typed object with defaults, not free-form records.

## 3. Use the shared tool frame

The page renders the six required states: loading, empty, options (with live preview),
working (progress + cancel), done (download + start over + size delta) and error (plain
language). Do not reimplement the drop zone, progress bar or download helper.

## 4. Tests

- Unit: happy path, malformed input, empty input, a Bengali fixture where relevant.
- Playwright: one happy path, one error path, 360 px viewport, no unexpected network.
- Add the tool to the registry-driven privacy test so it runs with the Phase 8 suite.

## 5. Docs and changelog

Update `docs/LIMITATIONS.md` with what the tool cannot do, and add a CHANGELOG line.
