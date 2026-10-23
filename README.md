# FilePolish

Private, in-browser file tools with an English and Bengali interface. Files are processed
on the user's device; there is no account, upload step or watermark.

> Status: **Phase 8 complete.** All 94 tools are ready and the app installs as a PWA.
> Visited local tools keep working offline. The catalogue covers PDF editing, signing,
> redaction, forms, OCR and document conversion; image editing, batch and palette tools;
> file/data tools from hashes to Excel; Bengali shaping and Bijoy→Unicode; and 23
> AI-assisted writing tools. Files never leave the device. Contact messages and AI text
> you explicitly send are the only data that reaches a server, each behind a clear notice.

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

| Route                                                | Status                 |
| ---------------------------------------------------- | ---------------------- |
| `/`                                                  | redirects to `/en`     |
| `/en`, `/bn`                                         | bilingual home         |
| `/features` `/faq` `/security` `/about` `/contact`   | content pages          |
| `/privacy` `/terms` `/cookies` `/donation`           | legal drafts / support |
| `/tools`                                             | catalogue + search     |
| `/tools/word-count`                                  | working local tool     |
| `/tools/*`                                           | 93 other ready tools   |
| `/api/contact`                                       | Resend contact handler |
| `/api/health`                                        | health probe           |
| `/api/ai`                                            | AI proxy (consent)     |
| `/offline`                                           | cached offline shell   |
| `/manifest.webmanifest` `/sitemap.xml` `/robots.txt` | PWA + SEO routes       |

## Design and engineering rules

- UI copy lives in `src/messages/{en,bn}.json`; tool names, blurbs and SEO live in the
  typed registry (`src/tools/registry.ts`).
- Every text/background pair must pass WCAG AA; enforced by a token-parsing test.
- Tool logic is pure and testable outside the browser; heavy work runs in Web Workers.
- All runtime code is same-origin except the Support Kori donation widget
  (`supportkori.com`, script and iframe), which the CSP allowlists explicitly and which
  loads only after a visitor chooses Support Me. Noto Sans Bengali is served from
  `public/fonts/` for both the UI and PDF workers.
- PDF.js cmaps, standard fonts, ICC profiles and WebAssembly decoders are vendored under
  `public/pdfjs/`; they are excluded from formatting/linting and updated only with the
  pinned `pdfjs-dist` package.
- Never invent package APIs; check the installed types before use.

See `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/ADDING_A_TOOL.md`,
`docs/LIMITATIONS.md`, `docs/DEPENDENCIES.md` and `docs/DEPLOYMENT.md`.
`docs/TOOL_AUDIT.md` tracks the current tool UX/a11y findings.

## Placeholders still to confirm

- `NEXT_PUBLIC_DONATION_URL` — the donation card is hidden while this is empty.
- `NEXT_PUBLIC_CONTACT_EMAIL` — used as the mailto fallback and as the recipient fallback
  when `CONTACT_TO_EMAIL` is empty.
- `RESEND_API_KEY`, `CONTACT_FROM_EMAIL` — server-only and required for API delivery. The
  form uses the mailto fallback until both are available and the sending domain is verified
  in Resend. `CONTACT_TO_EMAIL` is the recipient override.
- `NEXT_PUBLIC_SITE_URL` — the default is `https://www.filepolish.coderabd.site`; override it
  for previews.
- `AI_API_KEY` / `AI_MODEL` — server-only; required for the AI tools.

## Live site

The public deployment is <https://www.filepolish.coderabd.site>, hosted on Vercel. Configure
the variables above in the Vercel project; never put `RESEND_API_KEY` in a
`NEXT_PUBLIC_` variable. Step-by-step instructions, the Node-host alternative and the
post-deploy checklist are in `docs/DEPLOYMENT.md`.

## Licence

Application code: to be decided by the project owner. Third-party licences are listed in
`docs/DEPENDENCIES.md`. MuPDF (AGPL) is deliberately not used.
