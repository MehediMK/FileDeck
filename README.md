# FileDeck

Private, in-browser file tools with an English and Bengali interface. Files are processed
on the user's device; there is no account, upload step or watermark.

> Status: **Phase 2 (tool framework)** complete. The typed registry, catalogue, header
> search, lazy tool pages, file drop, worker harness and download helper are in place.
> **Word count** is the first real tool, running locally in a Web Worker. PDF and image
> tools follow in Phase 3, the remaining data tools and PDF editor in Phase 4, and AI
> tools in Phase 6.

## Requirements

- Node.js 24 (minimum 20.9)
- npm 11

## Development

```bash
npm install
cp .env.example .env.local   # optional for local work
npm run dev                  # http://localhost:3000 -> redirects to /en
```

Port 3000 is commonly taken by other local servers. Next.js picks the next free port and
prints it; Playwright always starts its own production server on port 4310 (override with
`PORT=... npm run test:e2e`).

## Checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm test                 # Vitest unit tests
npm run test:e2e         # Playwright: Chromium, WebKit, Pixel 7
npm run build
```

The first Playwright run needs browsers: `npx playwright install chromium webkit`.

## Routes

| Route                                              | Status                   |
| -------------------------------------------------- | ------------------------ |
| `/`                                                | redirects to `/en`       |
| `/en`, `/bn`                                       | bilingual home           |
| `/features` `/faq` `/security` `/about` `/contact` | content pages            |
| `/privacy` `/terms` `/cookies` `/donation`         | legal drafts / support   |
| `/tools`                                           | catalogue + search       |
| `/tools/word-count`                                | first working local tool |
| `/api/health`                                      | health probe             |
| `/api/ai`                                          | Phase 6                  |

## Design and engineering rules

- UI copy lives in `src/messages/{en,bn}.json`; tool names, blurbs and SEO live in the
  typed registry (`src/tools/registry.ts`).
- Every text/background pair must pass WCAG AA; enforced by a token-parsing test.
- Tool logic is pure and testable outside the browser; heavy work runs in Web Workers.
- No third-party runtime origins. CSP is `default-src 'self'`.
- Never invent package APIs; check the installed types before use.

See `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/ADDING_A_TOOL.md`,
`docs/LIMITATIONS.md` and `docs/DEPENDENCIES.md`.

## Placeholders still to confirm

- `NEXT_PUBLIC_DONATION_URL` — the donation card is hidden while this is empty.
- `NEXT_PUBLIC_CONTACT_EMAIL` — the contact form shows a "being finalised" notice while
  this is empty.
- `NEXT_PUBLIC_SITE_URL` — set to the production origin before deploying.
- `AI_API_KEY` / `AI_MODEL` — server-only, Phase 6.

## Licence

Application code: to be decided by the project owner. Third-party licences are listed in
`docs/DEPENDENCIES.md`. MuPDF (AGPL) is deliberately not used.
