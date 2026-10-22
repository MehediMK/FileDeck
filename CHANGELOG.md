# Changelog

All notable changes are recorded here. One line per phase or tool.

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
