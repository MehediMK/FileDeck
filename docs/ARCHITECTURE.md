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
3. The UI receives typed progress messages, enforces a short minimum visible working state
   to avoid flicker, and can terminate the worker on cancel.
4. The worker returns plain data. The UI builds a `Blob`, downloads it with an object URL
   that is revoked shortly afterwards, and derives a safe output name from the input.
5. The original file is never mutated. Word count, for example, exports
   `notes-word-count.txt` without touching `notes.txt`.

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

## Known Phase 2 limits

- Only **Word count** is ready. The other 56 registry entries are explicitly marked
  planned, with the phase in which they arrive. PDF and image tools are Phase 3.
- Word count accepts text files up to 5 MB and pasted text. The live preview is skipped
  above 200,000 characters; the worker still counts the full input. Characters are counted
  as code points, not grapheme clusters. Paragraphs are separated by line breaks.
- The worker is bundled by Turbopack. `worker-src 'self' blob:` is in the CSP for this and
  future worker previews.
- The CSP allows `'unsafe-inline'` for scripts/styles until a nonce pipeline is added in
  the Phase 8 security pass. This is tracked, not forgotten.
- Fonts currently use a system stack. Noto Sans Bengali will be self-hosted in Phase 5.
- The contact form needs `NEXT_PUBLIC_CONTACT_EMAIL`; without it the page explains that
  the address is being finalised. The donation card is hidden until
  `NEXT_PUBLIC_DONATION_URL` is set.
- Privacy, terms and cookies are drafts and say so on the page. They need legal review.
