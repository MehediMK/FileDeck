# Adding a tool

The framework is live. A tool is not finished by adding a card: the registry entry, pure
logic, UI states and tests must all land together.

## 1. Add one registry entry

`src/tools/registry.ts` is the only list of tools. The catalogue, search, header dialog,
home counts, related tools and tests all read from it.

```ts
defineTool({
  slug: 'merge',
  group: 'pdf',
  section: 'organise',
  name: { en: 'Merge PDF', bn: 'পিডিএফ মার্জ' },
  blurb: { en: 'Combine several PDFs...', bn: 'একাধিক পিডিএফ...' },
  accepts: ['application/pdf', '.pdf'],
  runsOn: 'browser',
  status: 'planned',
  phase: 3,
});
```

When the implementation is ready, make it visible:

```ts
status: 'ready',
phase: 3,
componentKey: 'merge-pdf', // add this key to ToolComponentKey
```

Rules:

- `slug` is unique, URL-safe and never changes after launch.
- Start planned. Only mark `ready` when a component key and a working, tested UI exist.
- `runsOn: 'ai-server'` requires the Phase 6 consent flow and the shared `/api/ai` route.
- `accepts` uses MIME types plus extensions where browsers are inconsistent.
- Both locales are required. Registry tests fail on empty copy or duplicate slugs.
- `seo` is derived from the localized name and blurb; override it only when a shorter
  search title is genuinely better.
- `section` is a typed search/catalogue grouping, not a free string. Extend `ToolSection`
  if a real new section appears.

## 2. Register the lazy component

Add the key to `ToolComponentKey` in `src/tools/registry.ts`, then map it in
`src/components/tools/tool-loader.tsx`:

```ts
const MergePdfTool = dynamic(
  () => import('./merge-pdf-tool').then((module) => module.MergePdfTool),
  { ssr: false, loading: () => <ToolLoading /> },
);
```

Keep the registry serializable. Do not import React components into it; search data and
home cards cross the server/client boundary.

## 3. Write the pure module first

```
src/tools/<slug>/
  logic.ts        pure: typed input + options -> typed result or Uint8Array
  protocol.ts     worker request/response types when a worker is used
src/workers/
  <slug>.worker.ts
```

The pure module must not import React, `window`, `document` or `URL.createObjectURL`.
Options are a typed object with defaults, not free-form records. Throw typed, mapped error
codes rather than user-facing English strings; the UI owns translation.

## 4. Use the shared frame

`ToolLayout` renders the breadcrumb, group/ready badges, privacy line and related tools.
For a file job, use `JobTool` from `src/components/tools/job-tool.tsx`; it owns the six
states, inspection, source ordering, progress, cancellation, object URLs and downloads.
Provide `inspect`, `execute`, `validate`, `renderOptions` and the translated labels. A
simple text transform can still implement its own states, as Word count does.

The six states, whether provided by `JobTool` or by hand:

| State   | Requirement                                         |
| ------- | --------------------------------------------------- |
| Loading | The dynamic import shows `ToolLoading`              |
| Empty   | `FileDrop` plus the tool's alternate input          |
| Options | Source summary, typed controls, live preview        |
| Working | Worker run, progress bar, cancel                    |
| Done    | Counts/size delta, download, start over             |
| Error   | Plain language and a retry path to empty or options |

Do not reimplement the drop zone or download helper. `FileDrop` handles drag, click,
picker, disabled state and the active drop label. `downloadText` / `downloadBlob` in
`src/lib/download.ts` own object URLs and revocation; `safeBaseName` preserves Bengali
letters and combining marks.

For workers, follow `word-count.worker.ts` and `word-count-tool.tsx`: type the messages,
terminate on cancel and unmount, ignore late results, and check the worker reference before
updating state.

## 5. Tests

- Unit: happy path, empty input, malformed input, Bengali fixture where relevant, and the
  option/result mapping.
- Registry: the entry has both locales, a valid phase, and a component key only when ready.
- Playwright: catalogue card, one happy path, cancel/working where meaningful, one error
  path, 360 px overflow and the Bengali page.
- Confirm no request carries file content. The Phase 3/4 suites already record requests during PDF merges, text extraction, a
  CSV conversion and a PDF editor export; extend that audit when a tool adds a new request
  type. Phase 8 keeps it as a
  release gate for every tool.

## 6. Docs and changelog

Update `docs/LIMITATIONS.md` with what the tool cannot do. Add a `CHANGELOG.md` line and,
when the phase finishes, update `docs/ROADMAP.md`. Run format, lint, typecheck, unit tests,
build and Playwright before reporting.
