# Changelog

All notable changes are recorded here. One line per phase or tool.

## [0.8.0] — Phase 7: all 37 Tier 2 tools

- Mark the last **37 tools** ready: 17 PDF, 13 image and 7 file/data tools. The registry now
  reports **94 ready, 0 planned** (36 PDF, 18 image, 19 file/data, 21 writing).
- Add PDF signing (canvas signature pad), text-layer redaction (removes matching show
  operators and covers the spots with black), text diffing between two PDFs, flatten,
  grayscale, crop, page-size reflow, N-up, AcroForm inspect/fill, scan→PDF, OCR on rendered
  pages, repair, Markdown/text/HTML→PDF, PDF→Markdown and a small chainable workflow.
- Add image caption, border, rounded corners, effects, transparency, meme, combine, collage,
  split-to-ZIP, OCR, Base64 data URI, palette extraction and honest 2× upscaling.
- Add XML↔JSON with XML validation, CSV↔Excel through `exceljs`, CSV splitting, epoch
  conversion and a Lorem generator, all in the existing local workers.
- Self-host the Tesseract.js engine, worker and `eng`/`ben` traineddata under `public/ocr/`
  so the CSP stays `default-src 'self'`. OCR is bounded to 100 pages per run.
- Add parser/diff unit tests and a Phase 7 browser suite (crop boxes, Letter reflow, N-up
  sheets, form values, signature stamping, redaction, workflows, ZIP tiles, data URIs,
  palettes, XML/CSV, OCR on Chromium). Bump the package to 0.8.0.

## [0.7.0] — Phase 6: AI tools and the server-only `/api/ai` route

- Mark the **23 Tier 3 AI tools** ready: 21 writing tools plus **PDF summarise** and
  **PDF translate**. The 34 local tools are unchanged.
- Add the shared `/api/ai` server route. It requires explicit consent per browser session,
  validates the slug/options/body, checks the origin, applies an in-memory 12-requests-per-10-minutes
  limit and enforces a 45-second provider timeout.
- Stream results through a single OpenAI-compatible endpoint configured with server-only
  `AI_API_KEY`, `AI_MODEL` and `AI_BASE_URL`. The route re-emits only FileDeck's own
  `delta`/`done`/`error` SSE events, never provider frames or raw prompt bodies. No prompt
  or output is logged, and provider error bodies are consumed rather than surfaced.
- Extract PDF text locally with PDF.js before sending anything; the PDF itself never leaves
  the device. PDF work is bounded to 80 pages/100 MB and 40,000 characters (12,000 for
  translation).
- Add the shared AI client with explicit consent copy, per-tool input limits and an
  "AI generated" label plus a check-facts disclaimer on every result.
- Add Phase 6 unit tests for request validation, SSE decoding, prompts and the route, plus
  browser coverage of consent, streaming, copy/lifecycle, PDF summarise/translate, error
  paths and a check that the request does not contain PDF bytes. Bump the package to 0.7.0.

## [0.6.0] — Phase 5: Bengali PDFs, Resend contact and the canonical domain

- Add the self-hosted OFL-licensed **Noto Sans Bengali** variable font. The UI serves it
  through `@font-face`; PDF workers fetch it only when a job contains Bengali text.
- Shape watermark and PDF-editor text with fontkit's OpenType layout, embed a subset and
  apply the per-glyph GPOS offsets with explicit text positioning. Conjuncts such as ক্ষ
  and জ্ঞ, pre-base vowels, reph and other marks now keep their visual placement instead of
  being collapsed by pdf-lib's plain `drawText`.
- Wrap shaped runs in an `ActualText` span carrying the original logical Unicode string.
  Poppler-based extraction returns the expected Bengali text rather than visual glyph order.
- Reject emoji and unsupported scripts before drawing, rather than emitting missing glyphs.
  Latin-1, Bengali, joiners, Bengali punctuation and common typographic marks are accepted.
- Fit long and rotated watermarks inside the page, including the rotated bounding box, and
  scale long labels down instead of clipping them.
- Add the Resend-backed **contact form** at `/api/contact`: server-side delivery, same-origin
  check, honeypot, 32 KB body cap, field limits, in-memory rate limiting, no-store responses
  and a mailto fallback when Resend is not configured. The API key never reaches the browser.
- Add English and Bengali contact states for sending, success, unavailable, rate limit,
  validation and network failure, plus a contact section in the privacy draft.
- Make `https://www.filedeck.mehedimk.site` the canonical site URL at the root path; no
  `NEXT_PUBLIC_BASE_PATH` is active for the custom domain.
- Raise the suite to **253 unit tests in 18 files** and **117 Playwright cases per browser
  profile** (234 across the local Chromium and mobile-Chromium matrix; WebKit runs in CI).
  Add fixture coverage for Bengali shaping offsets, watermark geometry, script validation,
  ActualText, contact parsing/payloads, the Resend route and Bengali happy/error paths.
- Keep the registry at **34 ready / 23 planned**. The Phase 6 writing tools are next.
- Add `docs/LIMITATIONS.md` notes for PDF.js ignoring `ActualText`, Bengali text coverage,
  Resend configuration and the remaining legal review. Bump the package to `0.6.0`.

## [0.5.0] — Phase 4: file/data tools, Bijoy and the PDF editor

- Add **12 tools**: SHA-256/384/512 hashes, CSV→JSON, JSON→CSV, Base64,
  change case, JSON format/minify, QR generation, password generation, ZIP create, ZIP
  extract, Bijoy→Unicode and the PDF editor. The registry now has **34 ready** entries and
  23 planned Phase 5–7 tools.
- Add a typed `data.worker.ts` and a reusable text workbench with paste, text-file input,
  translated validation, error locations for JSON, copy, download and start-over states.
- Add a strict JSON parser so syntax errors report line and column instead of only a
  generic parse failure.
- Add ZIP creation/extraction with a two-pass `fflate` check: entry count and claimed sizes
  are validated before decompression, names are made download-safe, and the 100 MB archive
  / 200 MB input and output limits are enforced.
- Add a client-only QR generator (PNG download), cryptographic password generator with
  class guarantees, and file/text hashing through Web Crypto. Nothing is uploaded.
- Add **Bijoy→Unicode** with pre-base vowel reordering, reph placement and conjunct
  sequences. The unit fixture table covers **73 known word pairs**.
- Add the **PDF editor**: text, image, rectangle, ellipse, arrow, freehand and highlight
  objects; select/move/resize/delete; page navigation; zoom; undo/redo; local export in a
  dedicated worker. Existing text is removed from the content stream rather than covered,
  and pages without edits keep their original content stream.
- Refuse unsafe existing-text edits when PDF.js text items do not pair one-to-one with
  content-stream text-showing operators, and explain the limitation in the UI.
- Raise the suite to **218 unit tests** and **109 Playwright cases per browser profile**
  (327 across Chromium, WebKit and Pixel 7). Phase 4 adds happy and error coverage for
  every new tool, editor undo/redo, download and original-text removal.
- Update home, footer, roadmap, limitation and dependency copy for Phase 4. The registry
  now reports 34 ready tools.

## [0.4.0] — Phase 3: PDF and image tools

- Add **21 local tools**: merge, split, compress, rotate, remove pages, extract pages,
  organise, page numbers, watermark, protect, unlock, metadata, JPG→PDF, PDF→JPG, PDF→PNG
  and PDF→TXT, plus image resize, compress, crop, convert and rotate.
- Add a shared `JobTool` shell for every file job: inspection, source ordering, typed
  options, live previews, worker progress, cancellation, results, downloads and retryable
  plain-language errors.
- Run pdf-lib structure changes in a dedicated `pdf.worker.ts` worker. Protect and unlock
  use the maintained `@cantoo/pdf-lib` fork for AES-256 encryption; stock `pdf-lib` cannot
  read or write encrypted PDFs.
- Render, rasterize and extract text with the self-hosted `pdfjs-dist` worker, cmaps,
  standard fonts, ICC profiles and WebAssembly decoders. No PDF.js asset is fetched from a
  CDN.
- Move image transforms to an `OffscreenCanvas` worker. Resize and crop keep the source
  format; rotation and conversion let the user choose one. JPEG output flattens
  transparency to white.
- Add safe PDF compression (object-stream rewrite) and strong compression (rasterized
  pages), with the text-trade-off explained before the run.
- Add page range parsing, page ordering, watermark/page-number placement, PDF metadata
  editing and deterministic output names with Bengali-safe fallbacks.
- Expand the suite to **101 unit tests** covering page ranges, every PDF operation, image
  geometry, text collection, render sizing, search, registry invariants and i18n parity.
- Add **51 Playwright cases** for the new tools across Chromium and the Pixel 7 profile:
  one happy path and at least one error path per tool, plus Bengali UI, cancellation,
  strong compression, PDF.js rendering/text output, 360px layouts and a no-network-upload
  audit.
- Document the Phase 3 limits: rasterized text, standard-font-only watermark and page
  numbers, EXIF handling, memory ceilings and the legal-review drafts.

## [0.3.0] — Phase 2: tool framework and word count

- Add a typed registry with 57 bilingual entries (19 PDF, 5 image, 21 writing, 12
  files/data), including status, phase, accepted types, privacy mode and popular flags.
- Add `/tools` with group tabs, shareable `?group=` links, live search, honest
  "in development" cards and registry-driven counts.
- Add header search with `/` and Ctrl/Cmd-K, arrow-key navigation and ready-tool links.
- Add static `/tools/[slug]` pages for ready tools, with breadcrumb, privacy note and
  related tools. Planned tools do not create empty pages.
- Implement **Word count** as the first real tool: file drop and paste, live preview,
  configurable counts, Web Worker execution with progress and cancel, downloadable report,
  Bengali-safe file names and plain-language errors.
- Add the shared file-drop component, lazy tool loader with a loading state, worker
  protocol and download helper.
- Replace the temporary Tools nav link; add real group counts and a filterable popular
  tool grid to the home page.
- Add unit tests for registry invariants, search, word-count logic and download names.
- Add Playwright coverage for catalogue filters/deep links, header search, worker round
  trip, cancellation, download, error handling, Bengali tool UI and 360 px layouts.

## [0.2.0] — Phase 1: bilingual shell and content

- Add header navigation, accessible mobile menu, language switcher (preserves the hash)
  and the full footer with explore, legal and support columns.
- Rebuild the home page with hero pipeline card, four tool groups, promises, planned
  popular jobs, three-step flow, showcase band, explainer, trust points, FAQ preview and
  an optional donation card.
- Add static pages in English and Bengali: features, 14-question FAQ, security, about,
  contact (mailto draft, no backend), privacy, terms, cookies and donation.
- Mark legal pages as drafts for legal review.
- Add unique per-page metadata, canonical URLs and en/bn hreflang, plus OG/Twitter cards.
- Add a Bengali heading line-height rule and unit tests for the mailto builder.
- Extend Playwright to 56 cases across Chromium and a mobile profile: every content page,
  Bengali routing, mobile menu, FAQ expansion, contact validation, hash-preserving language
  switching and 360px overflow checks.

## [0.1.0] — Phase 0: foundation

- Scaffold Next.js 16 App Router with TypeScript strict mode and Tailwind CSS 4.
- Add bilingual routing (`/en`, `/bn`) with next-intl, a persistent language toggle and
  original English/Bengali copy for the shell.
- Add semantic light/dark design tokens and a Vitest test that parses the CSS and enforces
  WCAG AA (4.5:1) contrast for every text pair.
- Add a dark-mode pre-hydration script and a CSS-driven theme toggle (no hydration flash).
- Add the minimal bilingual shell: header, footer, hero and three product promises.
- Add a strict CSP, security headers, `/api/health`, Vitest, Playwright (Chromium, WebKit,
  360 px) and GitHub Actions CI.
- Add architecture, tool-authoring, limitations and dependency docs.
