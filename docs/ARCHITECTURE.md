# Architecture

FileDeck is a bilingual (English/Bengali) file toolkit. The defining constraint is that
document, image and data tools run **inside the browser**; the only server work is the
optional AI route added in Phase 6.

## Stack

| Concern    | Choice                                          | Why                                                        |
| ---------- | ----------------------------------------------- | ---------------------------------------------------------- |
| Framework  | Next.js 16 App Router                           | Static rendering for tool pages, one serverless AI route   |
| Language   | TypeScript (strict, `noUncheckedIndexedAccess`) | Fewer runtime surprises in file parsers                    |
| Styling    | Tailwind CSS 4                                  | Small CSS output, token-driven theming                     |
| i18n       | next-intl 4                                     | Locale-prefixed routes, message catalogs, static rendering |
| Unit tests | Vitest                                          | Fast pure-function tests without a browser                 |
| End-to-end | Playwright                                      | Chromium, WebKit and a 360 px mobile profile               |

Tool-specific libraries are listed in `docs/DEPENDENCIES.md` and added in the phase that
uses them, so early installs stay small.

## Rendering model

- Every public route lives under `src/app/[locale]/...` and is rendered per locale.
- `src/proxy.ts` redirects `/` to `/en`, negotiates the browser language and keeps the
  locale segment on navigation.
- `src/i18n/request.ts` resolves the locale with `next/root-params` (Next 16.3+) and loads
  `src/messages/{locale}.json`. There is no runtime translation service.
- UI copy must come from message files. Brand names and URLs live in `src/config/site.ts`.
- Every content page builds metadata from `Metadata.pages.<key>` via `contentMetadata()`
  in `src/lib/seo.ts`, which adds canonical and en/bn/x-default alternates.

## Boundaries

```
src/
  app/            routes, layouts, metadata, the future /api/ai handler
  components/     shared shell, page header, FAQ list, legal frame, contact form
  config/         product constants (name, URLs, contact email) and nav items
  i18n/           routing, navigation wrappers, request config
  lib/            pure helpers (contrast, mailto, SEO alternates)
  messages/       en.json, bn.json
  tools/          (Phase 2+) typed registry + one module per tool
  workers/        (Phase 2+) Web Worker entry points
```

Planned tool structure, enforced from Phase 2:

- `src/tools/registry.ts` is the single source of truth for catalogue, search, related
  tools, sitemap and tests.
- Each tool has a pure `run(input, options) -> output` module, a thin React UI and a
  lazily loaded worker for heavy work.
- Pure modules do not import React, `window` or `document`, so they can run in Vitest and
  in a worker.

## Processing model

1. The user picks or drops files. Nothing is uploaded.
2. Heavy work runs in a Web Worker. The UI receives progress events and can cancel.
3. The worker returns a `Blob`/`Uint8Array`. The UI creates an object URL for preview and
   download, and revokes it when the tool is reset.
4. The original file is never mutated. Output names are derived from the input
   (`report.pdf` -> `report-merged.pdf`).

Server code is limited to `/api/ai`, which enforces acknowledgement, input length, rate
limits, a timeout and streaming, and never logs prompt bodies.

## Security baseline

- A strict Content-Security-Policy is set in `next.config.mjs`. `default-src 'self'`; no
  third-party origins. `worker-src 'self' blob:` for worker bundles and previews.
- `wasm-unsafe-eval` is allowed for pdf.js/tesseract WebAssembly; JS `eval` is not allowed
  in production.
- Fonts, PDF cmaps and standard fonts are self-hosted in later phases, so rendering does
  not touch a CDN.
- The Phase 8 Playwright privacy test will record every request during a tool run and fail
  on any cross-origin request or any request carrying file bytes.

## Accessibility and theming

- Semantic colour tokens are defined in `src/app/globals.css` for light and dark themes.
  `tests/unit/contrast.test.ts` parses those tokens and fails below WCAG AA (4.5:1) for
  every text pair.
- Dark mode is class-based (`html.dark`) with a pre-hydration script; the toggle is
  CSS-driven so it has no hydration mismatch.
- Touch targets are 44 px. Layouts are checked at 360 px.
- Bengali headings get a taller line box than Tailwind's display defaults; the rule lives
  outside `@layer base` so it wins over `text-*` utilities.

## Known Phase 1 limits

- No tool registry yet (Phase 2) and no file processing (Phases 3–4). The home page
  labels tool groups and popular jobs as planned instead of faking counts or links.
- The CSP allows `'unsafe-inline'` for scripts/styles until a nonce pipeline is added in
  the Phase 8 security pass. This is tracked, not forgotten.
- Fonts currently use a system stack. Noto Sans Bengali will be self-hosted in Phase 5.
- The contact form needs `NEXT_PUBLIC_CONTACT_EMAIL`; without it the page explains that
  the address is being finalised. The donation card is hidden until
  `NEXT_PUBLIC_DONATION_URL` is set.
- Privacy, terms and cookies are drafts and say so on the page. They need legal review.
