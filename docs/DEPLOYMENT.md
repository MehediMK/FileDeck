# Deployment

FilePolish is a Next.js 16 app with a static shell, client-side workers, and three small
server routes. The browser never uploads files; only contact messages and the AI tools'
explicitly confirmed text reach a server.

## What must run

| Part           | Why                                                           |
| -------------- | ------------------------------------------------------------- |
| Node server    | App Router rendering, locale redirect, security headers       |
| `/api/ai`      | Server-only AI key, consent checks and rate limit             |
| `/api/contact` | Resend delivery without exposing the key                      |
| Static assets  | `/_next/static`, `public/pdfjs`, `public/ocr`, `public/fonts` |

`output: 'export'` is **not** supported: the API routes, middleware locale redirect and
custom headers need a runtime. Vercel is the recommended shape; a Node host behind a CDN is
the alternative.

## Environment variables

| Variable                    | Scope  | Required | Notes                                               |
| --------------------------- | ------ | -------- | --------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`      | client | yes      | Canonical origin, e.g. `https://filepolish.example` |
| `NEXT_PUBLIC_CONTACT_EMAIL` | client | no       | Shown as a mailto fallback                          |
| `NEXT_PUBLIC_DONATION_URL`  | client | no       | Hides the support card while empty                  |
| `AI_API_KEY`                | server | for AI   | Never prefix with `NEXT_PUBLIC_`                    |
| `AI_MODEL`                  | server | for AI   | OpenAI-compatible model id                          |
| `AI_BASE_URL`               | server | no       | Defaults to the provider base URL                   |
| `RESEND_API_KEY`            | server | for mail | Contact delivery                                    |
| `CONTACT_FROM_EMAIL`        | server | for mail | Must be a verified Resend sender                    |
| `CONTACT_TO_EMAIL`          | server | no       | Inbox override                                      |

Rotate the AI and Resend keys if they were ever placed in a client-visible variable.

## Vercel (recommended)

1. Import the repository; keep the Next.js preset, Node 20 or newer.
2. Build command `npm run build`, install `npm ci`.
3. Add the variables above to Production and Preview separately.
4. Attach the domain and set `NEXT_PUBLIC_SITE_URL` to the final origin (no trailing slash).
5. Deploy. Vercel runs `/api/ai` and `/api/contact` as functions; the AI route declares a
   60-second maximum duration.
6. Verify the checklist below before announcing the domain.

The only third-party runtime embed is the Support Kori donation widget
(`supportkori.com`), already allowed in the CSP and loaded only after a visitor chooses
Support Me. If its payment flow opens another origin
inside the iframe, add that origin to `frame-src` in `next.config.mjs`. Any further embed
needs a CSP change and a review of the network-privacy suite.

## Node host behind a CDN

1. `npm ci && npm run build` on the server, then `npm run start -- -p 3000` under a process
   manager. Keep `NODE_ENV=production`.
2. Terminate TLS at the proxy and forward `Host`/`X-Forwarded-*` unchanged so canonical and
   locale redirects stay correct.
3. Cache `/_next/static/*`, `/pdfjs/*`, `/ocr/*` and `/fonts/*` as immutable. Do **not**
   cache `/api/*`, `/sw.js` or HTML with a long TTL; the service worker updates itself.
4. Set `NEXT_PUBLIC_SITE_URL` before building: it is inlined into the client bundle.

`next.config.mjs` already sends `Cache-Control: public, max-age=0, must-revalidate` for
`/sw.js` and the full security header set for every route.

## Deploy checklist

- `GET /api/health` returns 200.
- `/en` and `/bn` load, and the language switcher keeps the current page.
- `/sitemap.xml` contains both locales and `/robots.txt` points at it.
- `/manifest.webmanifest` is valid; DevTools → Application shows installable icons.
- Install the app, open one local tool, go offline, reload that tool and run it.
- Open an AI tool: no `/api/ai` request or banner without pressing the consent control.
- Send one contact message or confirm the mailto fallback.
- Lighthouse mobile on home and a tool page: Performance 90+, Accessibility 95+, SEO 100.
- No requests outside your origin and `supportkori.com` in the Network panel.

## Updating

- Bump `VERSION` in `public/sw.js` whenever caching rules change; activation deletes old
  caches.
- PWA icons and social cards are generated with `npm run assets` and committed.
- Deploy the server and static assets together: HTML from one build must reference its own
  chunk hashes.
