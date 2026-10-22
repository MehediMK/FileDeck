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
- UI copy must come from message files. Brand names, URLs and tool metadata live in
  `src/config/site.ts` and `src/tools/registry.ts`.
- Every content page builds metadata from `Metadata.pages.<key>` via `contentMetadata()`
  in `src/lib/seo.ts`, which adds canonical and en/bn/x-default alternates.
- `/tools` is statically rendered; the group filter is client state written to the URL with
  `history.replaceState` and read through `useSyncExternalStore`, so a deep link survives a
  reload without making the page dynamic.
- `/tools/[slug]` uses `generateStaticParams` for ready tools and `dynamicParams = false`.
  Planned tools are catalogue cards only; they do not generate empty pages.

## Boundaries

```
src/
  app/            routes, layouts, metadata, the future /api/ai handler
  components/     shared shell, page header, FAQ list, legal frame, contact form
  config/         product constants (name, URLs, contact email) and nav items
  i18n/           routing, navigation wrappers, request config
  lib/            pure helpers (contrast, download, mailto, SEO alternates)
  messages/       en.json, bn.json
  tools/          typed registry, search index, pure tool modules
  workers/        Web Worker entry points
```

Tool structure, enforced from Phase 2:

- `src/tools/registry.ts` is the single source of truth for the catalogue, search, related
  tools, home counts, sitemap and tests.
- `src/tools/search.ts` builds the serializable localized index and the pure filter used by
  both the catalogue and the header dialog.
- Each tool has a pure module under `src/tools/<tool>/`, a thin client UI under
  `src/components/tools/`, and optionally a worker under `src/workers/`.
- Pure modules do not import React, `window` or `document`, so they run in Vitest and in a
  worker.
- Components are referenced from the registry by a serializable `componentKey`, not by an
  import. `tool-loader.tsx` maps keys to `next/dynamic` imports, keeping the registry usable
  on the server and in client search data.
- `JobTool` in `src/components/tools/job-tool.tsx` owns the six-state file-job lifecycle.
  Tool wrappers provide inspection, option rendering, validation, a worker-backed
  `execute` function and copy. This keeps progress, cancellation, downloads, object-URL
  cleanup and error translation consistent across PDF and image tools.
- PDF structure operations and image transforms are pure-ish worker entry points. The
  operation modules receive byte arrays and options, never `File` objects, so they are
  testable in Node.

### Tool page states

`ToolLayout` supplies the breadcrumb, badges, privacy line and related tools. A tool owns
the six states:

| State   | Implementation                                                   |
| ------- | ---------------------------------------------------------------- |
| Loading | `next/dynamic` with a translated `ToolLoading` skeleton          |
| Empty   | FileDrop plus the tool's alternate input (paste, generate, etc.) |
| Options | Source summary, typed options, live preview                      |
| Working | Worker execution, progress bar, cancel                           |
| Done    | Result stats, download, start over                               |
| Error   | Plain-language message and a retry path back to empty or options |

The registry only marks a tool `ready` when it has a `componentKey`; planned entries show a
phase badge. This keeps the catalogue honest without dead links.

## Processing model

1. The user picks or drops files. Nothing is uploaded.
2. File API reads happen on the main thread; heavy analysis runs in a Web Worker created
   from a bundled URL (`new Worker(new URL('...', import.meta.url), { type: 'module' })`).
   pdf-lib operations run in `src/workers/pdf.worker.ts`; image transforms run in
   `src/workers/image.worker.ts` on an `OffscreenCanvas`.
3. Data tools use `src/workers/data.worker.ts`; the PDF editor exports through
   `src/workers/pdf-editor.worker.ts`. Both receive structured byte arrays and return
   transferable buffers. PDF.js has its own worker for parsing, page rendering and text
   extraction. Its worker,
   cmaps, standard fonts, ICC profiles and WebAssembly decoders are self-hosted under
   `public/pdfjs/`, so PDF compatibility does not depend on a CDN. The small amount of
   canvas orchestration stays on the main thread.
4. The UI receives typed progress messages, enforces a short minimum visible working state
   to avoid flicker, and can terminate the worker on cancel.
5. The PDF editor keeps overlays in PDF coordinates and converts them through the PDF.js
   page viewport for display. Existing-text removal rewrites only the selected page content
   stream, so untouched pages keep their original content stream. Export copies the source
   bytes into the editor worker so the in-memory editor state stays usable afterwards.
6. Workers return transferable byte buffers. The UI builds `Blob`s, downloads them with
   object URLs that are revoked on reset or unmount, and derives safe output names from the
   input.
7. The original file is never mutated. Merge, for example, exports `notes-merged.pdf`
   without touching `notes.pdf`.

Server code is limited to `/api/ai`, which enforces acknowledgement, input length, rate
limits, a timeout and streaming, and never logs prompt bodies.

## Security baseline

- A strict Content-Security-Policy is set in `next.config.mjs`. `default-src 'self'`; no
  third-party origins. `worker-src 'self' blob:` for worker bundles and previews.
- `wasm-unsafe-eval` is allowed for pdf.js/tesseract WebAssembly; JS `eval` is not allowed
  in production.
- Fonts, PDF cmaps and standard fonts are self-hosted in later phases, so rendering does
  not touch a CDN.
- The Phase 3 Playwright suite already records every request during a PDF merge and a PDF
  text extraction. It fails on cross-origin requests or any request carrying a body. Phase 8
  keeps this as a release gate while adding the remaining tools.

## Accessibility and theming

- Semantic colour tokens are defined in `src/app/globals.css` for light and dark themes.
  `tests/unit/contrast.test.ts` parses those tokens and fails below WCAG AA (4.5:1) for
  every text pair.
- Dark mode is class-based (`html.dark`) with a pre-hydration script; the toggle is
  CSS-driven so it has no hydration mismatch.
- Touch targets are 44 px. Layouts are checked at 360 px.
- Bengali headings get a taller line box than Tailwind's display defaults; the rule lives
  outside `@layer base` so it wins over `text-*` utilities.

## Known Phase 4 limits

- **34 tools are ready** (Word count, 21 Phase 3 PDF/image tools and 12 Phase 4 tools). The
  other 23 registry entries remain planned and show their phase instead of a dead link.
- PDF structural operations are capped at 20 files, 100 MB per file and 100 outputs. Strong
  compression and PDF-to-image rendering are capped at 100 selected pages.
- Strong compression rasterizes pages, so selectable text, links and annotations are lost;
  safe compression only rewrites object streams. Neither is OCR.
- Page numbers, watermarks and PDF editor text use Helvetica and reject non-WinAnsi text,
  including Bengali. Shaping is a Phase 5 task.
- The PDF editor removes existing text only when PDF.js text items map one-to-one to
  content-stream show operators. Complex layouts, Form XObjects and unusual encodings make
  the page read-only. It does not reflow text, edit images or OCR scans.
- File/data caps: 5 MB text workbench input, 100 MB hash input, 2,000 QR characters (real
  capacity is lower with high error correction), 100 ZIP files, 200 MB ZIP input, 100 MB ZIP
  archive and 200 MB claimed extraction output.
- CSV/JSON support is strict, not a spreadsheet engine: no formulas, comments, JSON5 or
  nested-object flattening. Bijoy conversion covers the common legacy mapping, not custom
  fonts.
- Image export uses Canvas and therefore does not preserve colour profiles or EXIF
  metadata. JPEG output flattens transparency to white.
- A worker can be terminated while running; the in-flight operation rejects with an abort
  error and the tool returns to its options state. PDF editor export copies the source and
  can need two to three times the file size in memory.
- Workers are bundled by Turbopack. `worker-src 'self' blob:` is in the CSP for the data,
  PDF, image and editor workers.
- The CSP allows `'unsafe-inline'` for scripts/styles until a nonce pipeline is added in
  the Phase 8 security pass, and `wasm-unsafe-eval` for PDF.js WebAssembly. This is tracked,
  not forgotten.
- Fonts currently use a system stack. Noto Sans Bengali will be self-hosted in Phase 5.
- The contact form needs `NEXT_PUBLIC_CONTACT_EMAIL`; without it the page explains that
  the address is being finalised. The donation card is hidden until
  `NEXT_PUBLIC_DONATION_URL` is set.
- Privacy, terms and cookies are drafts and say so on the page. They need legal review.
- WebKit passes in CI with `--with-deps`; the local host is missing the required GStreamer
  and AVIF libraries, so local browser checks use Chromium and the Pixel 7 profile.
