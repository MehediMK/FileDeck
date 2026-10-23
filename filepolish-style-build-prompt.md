# Build Prompt: Private, In-Browser File Toolkit (FilePolish-style)

Paste everything below the line into your CLI agent in an empty project folder.
Replace the `{{...}}` placeholders first. Run it phase by phase, not all at once.

---

## ROLE

You are a senior full-stack engineer. Build a free, no-sign-up web toolkit for everyday file jobs (PDF, image, writing, file/data tools) where **most processing happens in the user's browser** and files never leave the device. The product is bilingual (English + Bengali).

Work in phases. After each phase: run the tests, run the build, commit with a clear message, then stop and give me a short status (what works, what is next, anything blocked). Do not start the next phase until I say "continue".

## PRODUCT BRIEF

- **Name:** {{APP_NAME}} (my own original name, logo, colours and copy. Do not reuse any other product's name, logo, wording or images.)
- **Tagline idea:** "Drop a file. Pick the job." is taken as a style reference only. Write original copy.
- **Audience:** students, office workers and freelancers, especially Bengali speakers.
- **Promises (must be true in the code, not just on the page):**
  1. No account, no sign-up, no watermark.
  2. PDF, image and file tools run fully client-side. Files are never uploaded.
  3. The only network calls that carry user content are the AI tools, and the UI warns the user before each AI run.
  4. Works on phones, tablets and desktops; installable as a PWA.
  5. English and Bengali UI with a one-click toggle.

## TECH STACK (use unless you have a strong reason, and tell me why)

- Next.js (App Router) + TypeScript (strict) + Tailwind CSS
- Client-side PDF: `pdf-lib` (MIT) for create/modify, `pdf.js` (Apache-2.0) for rendering and text extraction
- Web Workers for heavy jobs so the UI never freezes
- OCR: `tesseract.js` (English + Bengali trained data), lazy-loaded
- Images: Canvas API, plus `browser-image-compression`-style logic written in-house
- ZIP: `fflate` or `jszip`
- QR: a small MIT-licensed library
- i18n: `next-intl` (or equivalent), locales `en` and `bn`
- Bengali PDF text shaping: embed Noto Sans Bengali and shape with `harfbuzzjs` (or an equivalent that handles conjuncts). Do NOT assume plain `drawText` shapes Bengali correctly. Verify with real conjunct examples.
- AI tools: one Next.js route handler that calls an LLM API using a server-side env var key. Include rate limiting, a max input length, and no logging of request bodies.
- Tests: Vitest for logic, Playwright for end-to-end
- PWA: web app manifest + service worker (offline shell and cached tool bundles)

**Licence warning:** MuPDF is AGPL. Do not add it. If a feature seems to need it, use the MIT/Apache libraries above and tell me what is missing instead.

## INFORMATION ARCHITECTURE

Routes:

```
/                       home (hero upload card, tool groups, popular tools, how it works, FAQ preview, donation card)
/tools                  full catalogue with category tabs, search, ?group=pdf|image|write|file
/tools/[slug]           one page per tool (shared layout, see TOOL PAGE)
/features  /faq  /security  /about  /contact  /blog  /donation
/privacy  /terms  /cookies
```

All routes exist in `/en/...` and `/bn/...`.

**Tool registry:** one typed registry file is the single source of truth. Each entry:

```ts
{ slug, group: 'pdf'|'image'|'write'|'file', section, name: {en, bn}, blurb: {en, bn},
  accepts: string[], runsOn: 'browser'|'ai-server', component, seo: {title, description}, popular?: boolean }
```

The catalogue page, search, header menus, related-tools list, sitemap and tests all read from this registry. Adding a tool = adding one registry entry and one component.

## TOOL CATALOGUE (target: ~100 tools, built in tiers)

**Tier 1 (build first, Phases 3-4):**

- PDF: `merge`, `split`, `compress`, `rotate`, `removePages`, `extract`, `organize`, `pageNumbers`, `watermark`, `protect`, `unlock`, `metadata`, `jpg2pdf`, `pdf2jpg`, `pdf2png`, `pdf2txt`, `edit` (the flagship editor)
- Image: `imgResize`, `imgCompress`, `imgCrop`, `imgConvert`, `imgRotate`
- File: `qr`, `csv2json`, `json2csv`, `zipCreate`, `unzip`, `wordCount`, `caseConvert`, `jsonFormat`, `textBase64`, `hashGen`, `passwordGen`
- Bengali: `bijoy2unicode`

**Tier 2 (Phase 7):**

- PDF: `sign`, `redact`, `compare`, `flatten`, `grayscale`, `crop`, `pageSize`, `nup`, `forms`, `scan2pdf`, `ocr`, `repair`, `md2pdf`, `txt2pdf`, `html2pdf`, `pdf2md`, `workflow` (chain steps, batch files)
- Image: `imgText`, `imgBorder`, `imgRound`, `imgEffects`, `imgTransparent`, `imgMeme`, `imgCombine`, `imgCollage`, `imgSplit`, `imgOcr`, `imgBase64`, `imgColors`, `imgUpscale`
- File: `xml2json`, `json2xml`, `csv2excel`, `excel2csv`, `csvSplit`, `epoch`, `lorem`

**Tier 3 (AI server, Phase 6):**

- `wParagraph`, `wEssay`, `wArticle`, `wComplete`, `wStory`, `wEmail`, `wRewrite`, `wGrammar`, `wImprove`, `wHumanize`, `wSummary`, `wTone`, `wOutline`, `wIdeas`, `wInstagram`, `wLinkedin`, `wHeadline`, `wFaq`, `wBusinessName`, `wScript`, `wProduct`, plus PDF `summarize` and `translate`

**Tier 4 (only if I ask, they need heavy or server-side conversion):**

- `word2pdf`, `ppt2pdf`, `excel2pdf`, `pdf2word`, `pdf2ppt`, `pdf2excel`, `pdf2pdfa`. Tell me honestly what is feasible fully client-side before building any of these. If it is not feasible, propose options and wait.

## TOOL PAGE (shared layout for every tool)

1. Header (logo, menu groups, search with `/` shortcut, language toggle, install button)
2. Breadcrumb: Home > All tools > {tool}
3. Tool area with exactly these states:
   - **Loading:** "Getting the tool ready..." (lazy-loaded bundle)
   - **Empty:** big drop zone, click-to-choose, drag-and-drop, mobile file picker
   - **Options:** tool-specific controls with a **live preview**
   - **Working:** progress bar, cancel button, UI stays responsive (Web Worker)
   - **Done:** download button, "start over", file size before/after where relevant
   - **Error:** plain-language message and what to try next (wrong type, password-protected, corrupt, out of memory)
4. A one-line privacy note under the drop zone ("stays on your device" or the AI warning)
5. Related tools list, short how-to (3 steps), tool-specific FAQ
6. Footer

Rules for every tool: original file is never modified; output filename is derived from the input; no watermark; keyboard accessible; works at 360px width.

## THE FLAGSHIP: PDF EDITOR (`/tools/edit`)

Build this carefully. It is the hardest and most valuable tool.

- Render pages with pdf.js on canvas with a thumbnail sidebar and zoom.
- **Add** text, images, rectangles, ellipses, arrows, freehand drawing and highlights. Every added object can be selected, dragged, resized, deleted, with undo/redo.
- **Edit existing content:** click existing text, image or shape to change or delete it. The old content must be **removed from the file**, not covered by a white box. Extract text runs with position, font, size and colour via pdf.js, and rewrite only the touched content stream objects. Keep the font where it is embedded and subsettable. Otherwise fall back to a close standard font and tell the user which fallback was used.
- Pages the user did not touch must be byte-for-byte equivalent in content.
- Scanned pages: detect "no text layer" and offer to run OCR first.
- Bengali text added by the user must shape correctly.
- Export a new PDF; never overwrite the original.
- Be honest in the UI about limits (unknown fonts, complex layouts). Do not claim perfect fidelity.

## BENGALI & i18n REQUIREMENTS

- Every user-visible string lives in locale files; no hard-coded text in components.
- Language toggle keeps the current page and swaps the locale in the URL.
- Fonts: load Noto Sans Bengali (self-hosted) for `bn`; a clean sans for `en`.
- `bijoy2unicode`: implement the legacy Bijoy (ANSI) to Unicode mapping, including reordering of pre-base vowel signs and conjunct handling. Add a test table of at least 40 known word pairs.
- `pdf2md` / `pdf2txt` on Bengali PDFs must return proper Unicode; document that legacy non-Unicode fonts may give limited results.
- Add Bengali test fixtures (conjuncts such as ক্ষ, জ্ঞ, শ্র, and vowel signs) to the e2e tests.

## AI TOOLS RULES

- One shared `/api/ai` route; the tool slug picks a server-side system prompt.
- Before the first AI run on a tool page, show a clear notice: "Your text is sent to an AI provider to produce the result." Require one click to acknowledge per session.
- Hard input limit, per-IP rate limit, request timeout, streaming output, and a friendly error on quota.
- Never log prompts or outputs. No user accounts. No storage of results.
- API key only in server env (`AI_API_KEY`); never shipped to the client.

## DESIGN DIRECTION (original, not a copy)

- Calm, minimal, card-based; centred hero with one big upload card; rounded tiles; generous spacing
- Pick my own palette: primary `{{FilePolish}}`, plus neutrals; check every text/background pair for WCAG AA contrast and write the check as a test
- Light and dark mode
- Mobile-first, touch targets at least 44px
- Home page sections in this order: hero upload, four tool-group cards with counts, key points (free / private / unlimited / bilingual), popular tools grid with filter chips, how-it-works (3 steps), feature showcases (editor, privacy, Bengali, cross-device), "What is {{FilePolish}}?" explainer, popular jobs links, trust points, FAQ preview, optional donation card, footer
- Use original illustrations and icons (open-licence icon set is fine, with attribution if required). No copied images.

## PRIVACY, SECURITY, PERFORMANCE

- Add a Content-Security-Policy that blocks any `fetch`/XHR/WebSocket to hosts other than: own origin, the AI route, and an explicit allow-list for CDN assets (prefer self-hosting fonts and PDF cmaps so there is no third-party call at all).
- Write a Playwright test that runs each Tier 1 tool with network recording and **fails if any request carries the file bytes** (assert no POST bodies, no requests to unknown hosts).
- Large files: stream or chunk where possible, show a memory warning above a configurable size, and handle `OutOfMemory` gracefully.
- Lighthouse targets on home and tool pages: Performance 90+, Accessibility 95+, SEO 100.
- Lazy-load each tool's code; the home page JS stays small.

## SEO & CONTENT

- Per-tool unique `<title>`, meta description, Open Graph and Twitter cards, canonical URL, hreflang for en/bn, JSON-LD (`SoftwareApplication` / `FAQPage`)
- `sitemap.xml` and `robots.txt` generated from the registry
- Static pages with real content: features, FAQ (9+ questions), security, about, contact (mailto form, no backend), privacy, terms, cookies. Write original text; mark legal pages "draft, review with a lawyer".

## MONETISATION

- No ads, no paywall. A single optional "support the project" card linking to `{{DONATION_URL}}`. No tracking cookies. If analytics are added, use a cookieless, privacy-friendly one and disclose it in /privacy.

## ENGINEERING RULES

- TypeScript strict, ESLint, Prettier; no `any` without a comment
- Each tool is a pure function module (`input files + options -> output files`) plus a thin UI, so it can be unit-tested without a browser
- Every Tier 1 tool needs: unit tests with fixture files, one Playwright happy-path test, one error-path test
- Keep a `docs/` folder: `ARCHITECTURE.md`, `ADDING_A_TOOL.md`, `LIMITATIONS.md` (be honest about what each tool cannot do)
- Small commits, one per tool or feature, imperative messages
- Never invent library APIs: check the installed package's types or docs before using a function
- If a requirement is infeasible or ambiguous, stop and ask me with 2-3 options instead of guessing

## PHASES (stop after each and report)

0. **Setup:** Next.js + TS + Tailwind, lint/test tooling, CI, CSP skeleton, i18n skeleton, design tokens with contrast test
1. **Shell:** header, footer, language toggle, theme toggle, home page (static), static content pages
2. **Framework:** tool registry, catalogue page with tabs + search, shared tool-page layout with all six states, worker harness, file drop component, download helper
3. **Tier 1 PDF + image tools** (not the editor yet)
4. **Tier 1 file/data tools + `bijoy2unicode`**, then the **PDF editor**
5. **Bengali pass:** font embedding with shaping, fixtures, `pdf2txt` Unicode check, full bn translation of all UI strings
6. **AI route + Tier 3 tools** with notice, limits and rate limiting
7. **Tier 2 tools**
8. **PWA, SEO, performance and accessibility pass, network-privacy test, docs, deploy config** (Vercel or static host plus a separate serverless function for `/api/ai`)

## DEFINITION OF DONE (per phase)

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass
- Playwright suite passes on Chromium and WebKit, including a 360px mobile viewport
- No console errors; no unexpected network requests during Tier 1 tool runs
- A short `CHANGELOG` entry and a status message to me

## START NOW

Begin with Phase 0. First, show me your plan for the folder structure and the exact dependencies (with versions and licences) you intend to install. Wait for my "continue" before writing code.
