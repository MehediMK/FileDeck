# Roadmap

FileDeck is built in phases. Each phase ends with lint, type checks, unit tests, a
production build, Playwright checks and a written status report. Work stops there until the
next **continue**.

Source of truth for scope: `filedeck-style-build-prompt.md`. This file tracks progress and
the concrete exit criteria for each phase.

Last updated: Phase 1 complete (October 2026).

## Status at a glance

| Phase | Theme                                                      | Status      |
| ----- | ---------------------------------------------------------- | ----------- |
| 0     | Setup: framework, tooling, CI, CSP, i18n, design tokens    | Complete    |
| 1     | Shell: header, footer, home, static content pages          | Complete    |
| 2     | Framework: registry, catalogue, tool page, worker harness  | **Next**    |
| 3     | Tier 1 PDF + image tools (editor excluded)                 | Not started |
| 4     | Tier 1 file/data + Bijoy, then the PDF editor              | Not started |
| 5     | Bengali pass: fonts, shaping, fixtures, full translation   | Not started |
| 6     | AI route + Tier 3 tools                                    | Not started |
| 7     | Tier 2 tools                                               | Not started |
| 8     | PWA, SEO, performance, accessibility, privacy test, deploy | Not started |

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

Deferred to later phases by design: tool counts, the filterable popular-tools grid, header
search and the install button. They depend on the registry (Phase 2) and PWA work
(Phase 8); no fake counts or dead links were shipped.

### Phase 2 — Framework (next)

- One typed tool registry as the single source of truth: `slug`, `group`, `section`,
  localized name/blurb, accepted types, `runsOn`, component key, SEO, optional `popular`.
- `/tools` catalogue with category tabs (`?group=pdf|image|write|file`), search and a
  `/` keyboard shortcut.
- Shared tool page at `/tools/[slug]` with breadcrumb, privacy line and exactly six states:
  loading, empty, options, working, done, error.
- File drop component: drag-and-drop, click to choose, mobile picker, type/size checks.
- Web Worker harness with progress reporting and cancellation; UI stays responsive.
- Download helper for object URLs and predictable file names.
- Replace the temporary Tools nav link and add real counts plus popular tools on the home
  page.

Exit: registry tests, catalogue/search E2E, all six page states reachable in a fixture tool,
and a worker round-trip test.

### Phase 3 — Tier 1 PDF and image tools

PDF: merge, split, compress, rotate, remove pages, extract, organize, page numbers,
watermark, protect, unlock, metadata, JPG→PDF, PDF→JPG, PDF→PNG, PDF→TXT. Image: resize,
compress, crop, convert, rotate. The PDF editor is excluded and belongs to Phase 4.

Each tool needs unit tests with fixture files, one Playwright happy path and one error path.

Exit: 21 tools usable; no unexpected network request carries file bytes; memory failures
produce a plain-language error.

### Phase 4 — Tier 1 file/data tools, Bijoy, PDF editor

File/data: QR code, CSV→JSON, JSON→CSV, ZIP create, unzip, word count, case convert, JSON
format, Base64, hashes, password generator. Bengali: Bijoy→Unicode. Then the flagship PDF
editor: add text, images and shapes; edit existing text; the original text is removed rather
than covered; untouched pages keep their content.

Exit: 13 more tools, the editor's edit/undo/export flow covered, and documented limits for
unknown fonts and complex layouts.

### Phase 5 — Bengali pass

Self-host Noto Sans Bengali, embed and subset fonts with HarfBuzz shaping, add Bengali
fixtures and the `pdf2txt` Unicode check, and complete the Bengali translation of every UI
string (including errors and tool copy).

Exit: conjuncts such as ক্ষ and জ্ঞ survive export, embedded text is extractable, and the
i18n parity/script tests cover all new keys.

### Phase 6 — AI route and Tier 3 tools

Server-only `/api/ai` with request validation, rate limiting, timeouts and no prompt/output
logging. A clear notice and one-click acknowledgement before text leaves the device. No
accounts. Tier 3: 21 writing tools plus PDF summarise and translate.

Exit: the only request carrying user content is the AI route; limits and failure modes are
tested; the UI labels AI output clearly.

### Phase 7 — Tier 2 tools

Advanced PDF (sign, redact, compare, flatten, grayscale, crop, page size, N-up, forms,
scan→PDF, OCR, repair, Markdown/text/HTML→PDF, PDF→Markdown, workflows), image tools (text,
border, rounding, effects, transparency, meme, combine, collage, split, OCR, Base64, colour
extraction, upscale) and data tools (XML↔JSON, CSV↔Excel, CSV split, epoch, Lorem).

Exit: every tool has the same tests, limits and privacy behaviour as Tier 1.

### Phase 8 — PWA, polish and deploy

Installable PWA with an offline shell and cached tool bundles. SEO (sitemap, robots, social
cards), performance budgets, accessibility audit and a network-privacy test. Final docs and
deploy configuration: static host plus a separate serverless function for `/api/ai`.

Exit: production deploy, Lighthouse/a11y checks, and no unexpected third-party origins.

## Tool tiers

Tier 1 (Phases 3–4): 34 tools — 17 PDF, 5 image, 11 file/data, 1 Bengali.

Tier 2 (Phase 7): 37 tools — 17 PDF, 13 image, 7 file/data.

Tier 3 (Phase 6, AI server): 23 tools — 21 writing, PDF summarise and translate.

Tier 4 (only on request): Word/PPT/Excel→PDF and PDF→Word/PPT/Excel/PDF/A. High-fidelity
Office conversion is not feasible fully client-side; options must be proposed and approved
before building.

## Non-negotiables

- Files are processed on the user's device except for explicitly labelled AI tools.
- Only the AI route may send user content, behind a clear warning and acknowledgement.
- No MuPDF (AGPL). Use MIT/Apache alternatives and state what is missing.
- Full English and Bengali UI; Bengali shaping is tested, not assumed.
- TypeScript strict; no `any` without a written justification.
- No third-party runtime origins; strict CSP.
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

- Final product name (FileDeck is provisional).
- `NEXT_PUBLIC_CONTACT_EMAIL` and `NEXT_PUBLIC_DONATION_URL`.
- Legal review of privacy, terms and cookies.
- Hosting and AI provider before Phase 6.

## Updating this file

When a phase finishes, update its row in the status table, add the date, record deliberate
deferrals in the phase notes, and add the matching `CHANGELOG.md` entry.
