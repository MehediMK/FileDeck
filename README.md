# FileDeck

Private, in-browser file tools with an English and Bengali interface. Files are processed
on the user's device; there is no account, upload step or watermark.

> Status: **Phase 0 (foundation)** complete. The bilingual shell, design tokens, CSP
> baseline and test tooling are in place. Tools start in Phases 3–5, the PDF editor in
> Phase 4, AI tools in Phase 6.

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
prints it; Playwright always starts its own dev server on port 4310 (override with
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

| Route                | Status                    |
| -------------------- | ------------------------- |
| `/`                  | redirects to `/en`        |
| `/en`, `/bn`         | bilingual shell (Phase 0) |
| `/api/health`        | health probe              |
| `/tools`, `/tools/*` | Phase 2                   |
| static content pages | Phase 1                   |
| `/api/ai`            | Phase 6                   |

## Design and engineering rules

- All user-visible copy lives in `src/messages/{en,bn}.json`.
- Every text/background pair must pass WCAG AA; enforced by a token-parsing test.
- Tool logic is pure and testable outside the browser; heavy work runs in Web Workers.
- No third-party runtime origins. CSP is `default-src 'self'`.
- Never invent package APIs; check the installed types before use.

See `docs/ARCHITECTURE.md`, `docs/ADDING_A_TOOL.md`, `docs/LIMITATIONS.md` and
`docs/DEPENDENCIES.md`.

## Placeholders still to confirm

- `NEXT_PUBLIC_DONATION_URL` — the donation card is hidden while this is empty.
- `NEXT_PUBLIC_SITE_URL` — set to the production origin before deploying.
- `AI_API_KEY` / `AI_MODEL` — server-only, Phase 6.

## Licence

Application code: to be decided by the project owner. Third-party licences are listed in
`docs/DEPENDENCIES.md`. MuPDF (AGPL) is deliberately not used.
