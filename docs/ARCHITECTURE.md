# Architecture

FilePolish is a bilingual (English/Bengali) file toolkit. The defining constraint is that
document, image and data tools run **inside the browser**; the server handles health checks,
contact-email delivery through Resend and a server-only AI route.

## Stack

| Concern    | Choice                                          | Why                                                        |
| ---------- | ----------------------------------------------- | ---------------------------------------------------------- |
| Framework  | Next.js 16 App Router                           | Static tool pages plus small server API routes             |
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
- `/contact` is dynamic because it chooses the Resend form or the mailto fallback from
  server environment variables. The choice is made on the server; the API key never reaches
  the browser.

## Boundaries

```
src/
  app/            routes, layouts, metadata, /api/contact and /api/ai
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
- `src/tools/pdf/text-support.ts` contains the pure script-coverage rules used by both the
  editor UI and the workers. Font loading and embedding stay in `src/tools/pdf/bengali.ts`
  so the editor bundle does not pull fontkit just to validate a string.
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
4. When Bengali text is present, the PDF worker fetches the self-hosted Noto Sans Bengali
   font, registers fontkit, shapes the run and embeds a subset. Latin-only jobs never load
   the font. The draw path applies fontkit's per-glyph offsets using a text matrix per
   line plus `TJ` adjustments and text rise for mark runs; pdf-lib's normal `drawText`
   would collapse marks and reph. The same `public/fonts/` file serves the UI through
   `@font-face`.
5. The UI receives typed progress messages, enforces a short minimum visible working state
   to avoid flicker, and can terminate the worker on cancel.
6. The PDF editor keeps overlays in PDF coordinates and converts them through the PDF.js
   page viewport for display. Existing-text removal rewrites only the selected page content
   stream, so untouched pages keep their original content stream. Export copies the source
   bytes into the editor worker so the in-memory editor state stays usable afterwards.
7. Workers return transferable byte buffers. The UI builds `Blob`s, downloads them with
   object URLs that are revoked on reset or unmount, and derives safe output names from the
   input.
8. The original file is never mutated. Merge, for example, exports `notes-merged.pdf`
   without touching `notes.pdf`.

Server code has three narrow entry points:

- `/api/health` returns a build-independent liveness response.
- `/api/contact` validates a bounded JSON body, checks the request origin, ignores a filled
  honeypot, applies a best-effort in-memory rate limit and sends the message through
  Resend. It never logs the message and never exposes `RESEND_API_KEY` to the client.
- `/api/ai` is server-only and provider-agnostic. It validates the AI tool slug,
  acknowledgement, bounded input and options, checks the origin and same-session consent,
  applies an in-memory rate limit, sends one OpenAI-compatible streaming request and
  re-emits only FilePolish's own `delta`/`done`/`error` SSE frames. It never logs prompt
  bodies or results, never accepts arbitrary prompts and confines the key to server env.

## AI route

- One route serves all 23 AI tools. Tool slugs map to server-side system prompts; the
  browser cannot choose an arbitrary persona or disable consent.
- The route accepts the configured tool slug, bounded text and at most tone, length,
  audience, result language and translation-target options. Unknown options are rejected.
- PDF summarise and translate extract their text in the browser with PDF.js and send only
  selected-page text, not the PDF itself. The text limit is 40,000 characters for
  summaries (12,000 for translation) and 80 pages.
- Each request has a 45 s timeout and 12 requests per IP in 10 minutes. Both are best
  effort because the counter is per serverless instance.
- Only `AI_API_KEY`, `AI_MODEL` and `AI_BASE_URL` are read on the server. No
  `NEXT_PUBLIC_` prefix is used and no provider key is reachable in the browser.
- FilePolish defines its own stable errors: `forbidden`, `invalidInput`, `unsupported`,
  `tooLong`, `rateLimited`, `quota`, `timeout`, `unavailable` and `failed`. Provider error
  bodies are consumed or ignored, not passed through to the UI.
- Unit tests cover consent, slug, size, origin, streaming and quota. E2E tests use
  intercepted same-origin responses and assert that the request carries only text.

## Security baseline

- A strict Content-Security-Policy is set in `next.config.mjs`. `default-src 'self'`; the
  only allowed third party is the Support Kori donation widget
  (`script-src`/`frame-src` for `supportkori.com`). Its script and iframe are created only
  after the visitor chooses Support Me, so no third-party request happens on page load.
  `worker-src 'self' blob:` for worker bundles and previews.
- `wasm-unsafe-eval` is allowed for pdf.js/tesseract WebAssembly; JS `eval` is not allowed
  in production.
- Fonts, PDF cmaps and standard fonts are self-hosted, so rendering does not touch a CDN.
- The Playwright suite records requests during tool runs and fails on unexpected
  cross-origin requests or POSTs. The Support Kori donation iframe is the one allowlisted
  embed; it is created on request, and requests inside it are the provider's.
  The contact API and `/api/ai` are the only browser-originated routes carrying user
  content; both are disclosed before use.

## Accessibility and theming

- Semantic colour tokens are defined in `src/app/globals.css` for light and dark themes.
  `tests/unit/contrast.test.ts` parses those tokens and fails below WCAG AA (4.5:1) for
  every text pair.
- Dark mode is class-based (`html.dark`) with a pre-hydration script; the toggle is
  CSS-driven so it has no hydration mismatch.
- Touch targets are 44 px. Layouts are checked at 360 px.
- Bengali headings get a taller line box than Tailwind's display defaults; the rule lives
  outside `@layer base` so it wins over `text-*` utilities.

## Delivery: PWA, SEO and budgets

- `public/sw.js` precaches `/en`, `/bn`, `/en/tools`, `/bn/tools` and both offline pages.
  Navigations are network-first and fall back to the cached page or the offline page.
  Static assets are stale-while-revalidate, with API calls, range requests, RSC payloads
  and worker scripts deliberately excluded.
- `src/app/manifest.ts`, `sitemap.ts` and `robots.ts` are metadata routes built from the
  registry, so a new tool appears in search and install metadata without extra edits.
  Tool, home and FAQ pages emit JSON-LD; Open Graph cards are generated per locale.
- Brand icons and social cards come from `scripts/generate-brand-assets.mjs` via
  `npm run assets`; the generated files under `public/` are committed.
- Playwright budgets cap script transfer (350 KB home, 500 KB tool) and axe scans keep
  WCAG A/AA regressions visible. Both run in the normal browser suite.
- Deployment is documented in `docs/DEPLOYMENT.md`: Vercel for the app plus API routes, or
  a Node host behind a CDN. Static export is not supported because the AI/contact routes
  and headers need a server.

## Known Phase 6 limits

- **94 tools are ready** (71 local tools plus the 23 Phase 6 AI tools). Phase 8 added the
  PWA, SEO routes, performance/a11y checks and the deployment guide; all phases are done.
- Watermarks and editor text support Latin and Bengali. Page numbers remain Helvetica with
  Latin digits. Emoji and other scripts are rejected instead of producing missing glyphs.
- Bengali is shaped through `@cantoo/fontkit` and embedded as a subset. `ActualText` gives
  Poppler and compatible viewers the logical string; PDF.js ignores `ActualText`, so its
  extraction can reorder a pre-base vowel.
- PDF structural operations are capped at 20 files, 100 MB per file and 100 outputs. Strong
  compression and PDF-to-image rendering are capped at 100 selected pages.
- Strong compression rasterizes pages, so selectable text, links and annotations are lost;
  safe compression only rewrites object streams. Neither is OCR.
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
- Noto Sans Bengali is self-hosted and loaded with `font-display: swap`; the UI falls back
  to the system Bengali stack while it downloads.
- The contact form uses Resend when `RESEND_API_KEY`, `CONTACT_FROM_EMAIL` and a recipient
  are configured. Otherwise it falls back to `NEXT_PUBLIC_CONTACT_EMAIL` as a mailto draft,
  or explains that the address is being finalised. The donation card is hidden until
  `NEXT_PUBLIC_DONATION_URL` is set.
- The contact rate limiter is in memory and per serverless instance. It reduces casual
  abuse, not a distributed attack; a shared store would be needed for a hard limit.
- Privacy, terms and cookies are drafts and say so on the page. They need legal review.
- WebKit passes in CI with `--with-deps`; the local host is missing the required GStreamer
  and AVIF libraries, so local browser checks use Chromium and the Pixel 7 profile.
