# Roadmap

FilePolish is built in phases. Each phase ends with lint, type checks, unit tests, a
production build, Playwright checks and a written status report. Work stops there until the
next **continue**.

Source of truth for scope: `filepolish-style-build-prompt.md`. This file tracks progress and
the concrete exit criteria for each phase.

Last updated: Phase 8 complete (October 2026).

## Status at a glance

| Phase | Theme                                                      | Status   |
| ----- | ---------------------------------------------------------- | -------- |
| 0     | Setup: framework, tooling, CI, CSP, i18n, design tokens    | Complete |
| 1     | Shell: header, footer, home, static content pages          | Complete |
| 2     | Framework: registry, catalogue, tool page, worker harness  | Complete |
| 3     | Tier 1 PDF + image tools (editor excluded)                 | Complete |
| 4     | Tier 1 file/data + Bijoy, then the PDF editor              | Complete |
| 5     | Bengali pass: fonts, shaping, fixtures, full translation   | Complete |
| 6     | AI route + Tier 3 tools                                    | Complete |
| 7     | Tier 2 tools                                               | Complete |
| 8     | PWA, SEO, performance, accessibility, privacy test, deploy | Complete |

## Phase details

### Phase 0 — Setup (complete)

Next.js 16 App Router, React 19, TypeScript strict, Tailwind 4, next-intl. ESLint,
Prettier, Vitest and Playwright. CI workflow. `/api/health`. CSP and security headers.
Locale-prefixed routing with `/` → `/en`. Semantic colour tokens with an automated WCAG AA
contrast test. Architecture, dependency and limitation docs.

### Phase 1 — Shell and content (complete)

Sticky header with desktop navigation and an accessible mobile menu. Language switcher
(preserves the section hash) and light/dark theme toggle. Full home page: hero pipeline
card, four tool groups, promises, planned jobs, three-step flow, showcase band, explainer,
trust points, FAQ preview and an optional donation card. Static pages in English and
Bengali: features, FAQ (14 questions), security, about, contact, privacy, terms, cookies and
donation. Per-page metadata, canonical URLs and `en`/`bn`/`x-default` alternates. Legal
pages are marked as drafts.

Tool counts, the filterable popular-tools grid and header search were deliberately deferred
to Phase 2 because they depend on the registry. The install button waits for Phase 8. No
fake counts or dead links were shipped.

### Phase 2 — Framework (complete)

- Added one typed registry with **57 entries**: 19 PDF, 5 image, 21 writing and 12
  files/data. Thirty-four are Tier 1 and 23 are the Phase 6 AI tools. Each entry has a
  unique slug, group, section, bilingual name/blurb, accepted types, `runsOn`, status,
  phase, optional component key, optional `popular` flag and SEO copy.
- Added `/tools` with group tabs, `?group=pdf|image|write|file` deep links, live search,
  result counts and honest "in development" cards for planned tools.
- Added header search with `/` and Ctrl/Cmd-K shortcuts, keyboard result navigation and
  links to ready tools.
- Added static `/tools/[slug]` pages for ready tools only; planned entries do not lead to
  empty pages. Each page has a breadcrumb, group and status badges, a privacy line and
  related tools.
- Implemented **Word count** as the real pilot tool rather than a fake fixture. It exercises
  all six states: lazy-loaded loading, empty, options with live preview, working with a
  progress bar and cancel, done with a downloadable report, and plain-language errors.
- Added the file-drop component (drag, click, mobile picker, 5 MB and type checks), a
  Web Worker harness with cancellation, and a download helper with Bengali-safe names.
- Replaced the temporary Tools link with `/tools`; the home page now uses real registry
  counts and a filterable popular-tools grid.
- Kept the pilot local: the word count runs in a worker and makes no network request. The
  registry marks every AI tool `runsOn: 'ai-server'` and Phase 6.

Exit met: registry invariants, search, word count and download units pass; Chromium and the
Pixel 7 profile cover catalogue filtering, deep links, header search, the worker round trip,
cancellation, report download, an error path and the Bengali tool page at 360 px.

Pulling word count forward from Phase 4 gave the framework a real consumer. Phase 4 still
contains the remaining 10 file/data tools, Bijoy→Unicode and the PDF editor.

### Phase 3 — Tier 1 PDF and image tools (complete)

- Added all **21 tools** (22 ready including the Phase 2 Word count): PDF merge, split,
  compress, rotate, remove pages, extract pages, organise, page numbers, watermark,
  protect, unlock, metadata, JPG→PDF, PDF→JPG, PDF→PNG and PDF→TXT; image resize,
  compress, crop, convert and rotate. The PDF editor stays in Phase 4.
- Added one shared `JobTool` shell for inspection, source ordering, typed options, previews,
  progress, cancellation, downloads and retryable plain-language errors.
- pdf-lib structural work runs in `pdf.worker.ts`; image transforms run in an
  `OffscreenCanvas` worker. Protect/unlock uses `@cantoo/pdf-lib` for AES-256 because stock
  `pdf-lib` cannot read or write encrypted PDFs.
- PDF.js renders pages, makes thumbnails, extracts text and powers safe/strong compression.
  Its worker, cmaps, standard fonts, ICC profiles and WebAssembly decoders are self-hosted
  under `public/pdfjs/`.
- Every tool has unit coverage plus Playwright happy and error paths. Bengali UI, strong
  compression, PDF.js image/text output and an audit that no request carries file bytes
  also run in the browser suite.

Exit met: 21 new tools usable (22 ready total); the network audit found no cross-origin
request and no request carrying file bytes; memory and other failures surface translated,
plain-language messages. The editor, OCR and unknown-font shaping are explicitly deferred
instead of being faked.

Deferrals: unknown-font text shaping and Bengali PDF output wait for Phase 5; OCR,
redaction, signing and other Tier 2 work wait for Phase 7.

### Phase 4 — Tier 1 file/data tools, Bijoy, PDF editor (complete)

- Added the remaining **11 file/data tools** — hashes, CSV→JSON, JSON→CSV, Base64,
  change case, JSON format, QR, password generator, ZIP create and ZIP extract — plus
  **Bijoy→Unicode** and the **PDF editor**.
- Added a typed `data.worker.ts` pipeline and a reusable text workbench. CSV/JSON parsing,
  hashing, ZIP work and Bijoy conversion are pure modules with fixture coverage; ZIP
  extraction validates entry count and claimed sizes before decompressing.
- Added a strict JSON parser with line/column errors, because V8's `JSON.parse` messages
  omit a usable position for some syntax errors.
- Added the flagship editor with text, image, rectangle, ellipse, arrow, freehand and
  highlight objects, select/move/resize/delete, page navigation, zoom, undo/redo and worker
  export. Existing text is removed from content streams, not covered, and untouched pages
  keep their content streams.
- Added 117 unit tests and 17 Playwright cases per profile for Phase 4 (218 unit tests and
  327 browser cases in total across Chromium, WebKit and Pixel 7).
- Documented the editor's real limit: existing text is only editable when PDF.js text items
  pair one-to-one with content-stream show operators. Text in Form XObjects and complex
  layouts becomes read-only instead of being edited unsafely.

Exit met: **34 of 57 tools are ready** and 23 remain planned for Phases 5–7. The editor
covers add/undo/redo/export and original-text removal. Bengali PDF shaping, complex text
layouts and OCR remain explicit Phase 5/7 work.

### Phase 5 — Bengali pass (complete)

- Self-hosted the variable **Noto Sans Bengali** font under `public/fonts/` with its SIL OFL
  licence. The UI loads it through `@font-face`; PDF workers fetch the same file from the
  site origin, never from a CDN.
- Added `@cantoo/fontkit` and a small font module that registers the OpenType layout engine,
  embeds a subset only when Bengali text is present, and throws a translated error if the
  resource is unavailable.
- Watermark and PDF-editor text now embed the font, use OpenType shaping and apply the
  per-glyph offsets. Pre-base vowel reordering and conjuncts such as ক্ষ and জ্ঞ stay
  intact.
- Added `ActualText` spans around Bengali text. PDF viewers that honour the entry (including
  Poppler) copy the original logical string rather than the visual glyph order.
- Added fixture coverage for shaping, subset embedding, `ActualText`, missing-font errors
  and a PDF.js Unicode round-trip; added browser coverage for Bengali watermarks, editor
  export, contact copy and 360 px layout.
- Completed the Bengali copy for the new contact form, privacy exceptions, PDF hints and
  status text. The i18n parity test still requires every key in both locales.
- Added **Resend** contact delivery through `/api/contact`, with validation, a honeypot,
  same-origin checks, short field limits, a best-effort in-memory rate limit and an explicit
  mailto fallback when the server variables are missing. Messages are never logged by
  FilePolish. Privacy, security and FAQ copy disclose the new route.

Exit met: conjuncts survive export, `ActualText` preserves the logical Unicode string for
external extraction, the suite passes, and every UI key exists in both locales.

### Phase 6 — AI route and Tier 3 tools (complete)

- Added the 23 Tier 3 tools to the registry as ready: 21 writing tools plus
  **PDF summarise** and **PDF translate**.
- Added one server-only `/api/ai` route. It requires an explicit consent acknowledgement
  per browser session, validates the slug, bounded text and options, checks the request
  origin, applies an in-memory **12 requests / 10 minutes / IP** limit and enforces a
  45-second provider timeout.
- Streamed responses use an OpenAI-compatible endpoint configured with server-only
  `AI_API_KEY`, `AI_MODEL` and `AI_BASE_URL`. The route re-emits only FilePolish's own
  `delta`/`done`/`error` SSE events, never provider frames or raw prompt bodies.
- PDF tools extract text locally with PDF.js and send only that text to the server. The PDF
  itself never leaves the device. Summaries accept 40,000 characters over up to 80 pages;
  translation accepts 12,000 characters per run.
- Added the shared AI client with explicit consent copy, per-tool input limits and an
  "AI generated" label plus a check-facts disclaimer on every result.
- Added unit coverage for request validation, SSE decoding, prompts and the route itself,
  plus browser coverage of consent, streaming, copy/lifecycle, PDF summarise/translate,
  local extraction, error paths and a check that the request does **not** contain PDF bytes.

Exit met: the AI route is one of only two user-content routes, alongside the disclosed
contact form; limits and failure modes are tested; the UI labels AI output clearly.

### Phase 7 — Tier 2 tools (complete)

- Added all **37 remaining tools**, so every registry entry (94) is now ready: 36 PDF,
  18 image, 19 file/data and 21 writing.
- PDF: sign, redact, compare, flatten, grayscale, crop, page size, N-up, fill forms,
  scan→PDF, OCR, repair, Markdown/text/HTML→PDF, PDF→Markdown and workflows. Signing and
  redaction reuse the editor's content-stream removal and worker export. Page-size,
  flatten and grayscale re-render pages, and the UI says so. N-up embeds source pages.
- Image: caption, border, rounded corners, effects, transparency, meme, combine, collage,
  split (ZIP), OCR, Base64, palette extraction and upscale. Batch/palette work shares the
  image worker; split emits a ZIP.
- Data: XML↔JSON (validated XML), CSV↔Excel, CSV split, epoch converter and Lorem.
- Self-hosted Tesseract.js core, worker and `eng`/`ben` traineddata under `public/ocr/`;
  OCR renders PDF pages locally and never uploads them. 100 pages per run.
- Added 16 parser/diff unit tests and 25 browser cases per profile (46 passed and 2
  skipped across Chromium and mobile Chromium; OCR runs once), covering crop boxes, Letter reflow, N-up sheet counts, form values, signature
  stamping, redaction, workflows, ZIP tiles, data URIs, palettes, XML, CSV and OCR.

Exit met: every tool has the same tests, limits and privacy behaviour as Tier 1, and the
registry reports 94 ready, 0 planned.

### Phase 8 — PWA, polish and deploy (complete)

- Added an installable PWA: a hand-written service worker that precaches the shell and
  offline page, runtime-caches tool pages and chunks, never caches API calls or user files,
  plus a manifest, 192/512/maskable icons and an install button. Offline pages exist in both
  locales.
- Added registry-driven `sitemap.xml` (210 URLs with hreflang alternates), `robots.txt`,
  JSON-LD (`WebSite` + `SoftwareApplication` on the home page, `SoftwareApplication` per
  tool, `FAQPage` on the FAQ) and per-locale Open Graph/Twitter cards.
- Enforced script-transfer budgets in the browser suite: under 350 KB on the home page and
  under 500 KB on a tool page. Tool code stays lazy-loaded.
- Audited WCAG 2 A/AA with axe on the home, catalogue, a tool, FAQ, contact, Bengali home
  and a 360px tool layout. No serious or critical violations.
- Extended the network-privacy checks to Tier 2 PDF/image tools (same-origin only, no POST
  bodies) and asserted that opening an AI tool sends nothing before consent.
- Documented deployment in `docs/DEPLOYMENT.md`, added `npm run assets` for reproducible
  brand assets, and set the service worker to revalidate on every update.

Exit met: the app is installable, works offline for visited tools, has no unexpected
third-party origins, and the deployment path (Vercel, or a Node host behind a CDN) is
documented. Local Lighthouse runs scored 97/100/92 on the home page and 99/100/92 on a
tool page (performance/accessibility/SEO); the SEO 92 is only the canonical host mismatch
when measuring on `127.0.0.1`, so the production origin reaches the target. The actual
production domain remains a manual owner step requiring account access; the build itself
is deploy-ready.

## Tool tiers

Tier 1 (Phases 3–4, with word count completed in Phase 2): 34 tools — 17 PDF, 5 image,
11 file/data, 1 Bengali.

Tier 2 (Phase 7, complete): 37 tools — 17 PDF, 13 image, 7 file/data.

Tier 3 (Phase 6, AI server): 23 tools — 21 writing, PDF summarise and translate. All
23 are ready behind consent.

Tier 4 (only on request): Word/PPT/Excel→PDF and PDF→Word/PPT/Excel/PDF/A. High-fidelity
Office conversion is not feasible fully client-side; options must be proposed and approved
before building.

## Non-negotiables

- Files are processed on the user's device except for explicitly labelled AI tools.
- Only the AI tools and the contact form may send user content; both are disclosed first.
  Files never leave the device.
- No MuPDF (AGPL). Use MIT/Apache alternatives and state what is missing.
- Full English and Bengali UI; Bengali shaping is tested, not assumed.
- TypeScript strict; no `any` without a written justification.
- Strict CSP; the only third-party runtime embed is the Support Kori donation widget.
- No ads, no paywall, no tracking cookies, no watermark.
- Original branding, copy, colours and icons.

## Definition of done (every phase)

- `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
  pass.
- Playwright passes on Chromium and WebKit, including a 360px viewport.
- No console errors and no unexpected network requests during local tool runs.
- `CHANGELOG.md` entry and a short status report before the next phase.

WebKit needs system libraries that are unavailable on the current local machine; CI
installs them with `--with-deps`. Local runs use Chromium and the mobile profile.

## Open decisions

- Final product name (FilePolish is provisional).
- `CONTACT_FROM_EMAIL` / `CONTACT_TO_EMAIL` and the verified Resend domain.
- `NEXT_PUBLIC_DONATION_URL`.
- Legal review of privacy, terms and cookies.
- Hosted AI provider credentials: `AI_API_KEY`, `AI_MODEL` and `AI_BASE_URL`.

## Updating this file

When a phase finishes, update its row in the status table, add the date, record deliberate
deferrals in the phase notes, and add the matching `CHANGELOG.md` entry.
